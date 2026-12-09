require('reflect-metadata');
require('dotenv/config');
const { before, after, test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { mkdtemp, readdir, readFile, rm, stat } = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const argon2 = require('argon2');
const { Client } = require('pg');
const { PrismaPg } = require('@prisma/adapter-pg');
const { Test } = require('@nestjs/testing');
const { ValidationPipe } = require('@nestjs/common');
const { JwtService } = require('@nestjs/jwt');
const cookieParser = require('cookie-parser');
const request = require('supertest');
const { io } = require('socket.io-client');

// 실행 중인 앱의 비밀키·허용 출처를 사용하지 않는다.
process.env.JWT_SECRET = 'users-integration-test-secret-only-not-real';
const ORIGIN = 'http://localhost:3000';
process.env.CORS_ORIGIN = ORIGIN;
const { AuthModule } = require('../dist/auth/auth.module');
const { UsersModule } = require('../dist/users/users.module');
const { ChatModule } = require('../dist/chat/chat.module');
const { TeamsModule } = require('../dist/teams/teams.module');
const {
  TeamAssignmentsModule,
} = require('../dist/team-assignments/team-assignments.module');
const { FilesModule } = require('../dist/files/files.module');
const { AssignmentsModule } = require('../dist/assignments/assignments.module');
const { PrismaService } = require('../dist/prisma/prisma.service');
const { PrismaClient } = require('../dist/generated/prisma/client');

const schema = `users_test_${randomUUID().replaceAll('-', '')}`;
const PASSWORD = 'correct-horse-battery';
let setup;
let prisma;
let app;
let server;
let baseUrl;
let jwt;
let schemaCreated = false;
let uploadDir;
const users = {};
const cookies = {};
const sockets = [];
let team;

before(async () => {
  const connectionString =
    process.env.CALENDAR_TEST_DATABASE_URL ?? process.env.DATABASE_URL;
  assert.ok(connectionString, '로컬 테스트 DB 연결 문자열이 필요합니다.');
  assert.ok(
    ['localhost', '127.0.0.1', '[::1]'].includes(
      new URL(connectionString).hostname,
    ),
    '테스트는 로컬 PostgreSQL에서만 실행합니다.',
  );

  uploadDir = await mkdtemp(path.join(os.tmpdir(), 'gaesin-users-test-'));
  process.env.UPLOAD_DIR = uploadDir;

  setup = new Client({ connectionString, connectionTimeoutMillis: 5000 });
  await setup.connect();
  await setup.query(`CREATE SCHEMA "${schema}"`);
  schemaCreated = true;
  await setup.query(`SET search_path TO "${schema}"`);
  const migrationRoot = path.join(__dirname, '../prisma/migrations');
  const entries = await readdir(migrationRoot, { withFileTypes: true });
  for (const entry of entries
    .filter((entry) => entry.isDirectory())
    .sort((a, b) => a.name.localeCompare(b.name))) {
    await setup.query(
      await readFile(
        path.join(migrationRoot, entry.name, 'migration.sql'),
        'utf8',
      ),
    );
  }
  prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString }, { schema }),
  });
  await prisma.$connect();

  const passwordHash = await argon2.hash(PASSWORD, { type: argon2.argon2id });
  for (const [key, nickname] of [
    ['owner', '팀장'],
    ['member', '팀원'],
    ['limited', '대입 시험'],
  ]) {
    users[key] = await prisma.user.create({
      data: { email: `${key}@example.test`, nickname, passwordHash },
    });
  }
  team = await prisma.team.create({
    data: {
      name: '캡스톤 팀',
      inviteCode: 'USERSTEAM2',
      ownerId: users.owner.id,
      team_members: {
        create: [
          { userId: users.owner.id, role: 'OWNER' },
          { userId: users.member.id, role: 'MEMBER' },
        ],
      },
    },
  });

  const moduleRef = await Test.createTestingModule({
    imports: [
      AuthModule,
      UsersModule,
      ChatModule,
      TeamsModule,
      TeamAssignmentsModule,
      FilesModule,
      AssignmentsModule,
    ],
  })
    .overrideProvider(PrismaService)
    .useValue(prisma)
    .compile();
  app = moduleRef.createNestApplication({ logger: false });
  app.use(cookieParser());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  await app.listen(0, '127.0.0.1');
  server = app.getHttpServer();
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  jwt = moduleRef.get(JwtService);
  for (const [key, user] of Object.entries(users))
    cookies[key] =
      `__Host-access_token=${jwt.sign({ sub: user.id.toString() })}`;
});

after(async () => {
  for (const socket of sockets) socket.disconnect();
  try {
    await app?.close();
  } finally {
    try {
      await prisma?.$disconnect();
    } finally {
      try {
        if (schemaCreated) {
          await setup.query('SET search_path TO public');
          // 이 테스트가 생성한 무작위 스키마만 정리한다. public 데이터는 건드리지 않는다.
          await setup.query(`DROP SCHEMA "${schema}" CASCADE`);
        }
      } finally {
        await setup?.end();
        if (uploadDir) await rm(uploadDir, { recursive: true, force: true });
      }
    }
  }
});

const as = (key) => ({
  get: (url) => request(server).get(url).set('Cookie', cookies[key]),
  post: (url) => request(server).post(url).set('Cookie', cookies[key]),
  put: (url) => request(server).put(url).set('Cookie', cookies[key]),
  delete: (url) => request(server).delete(url).set('Cookie', cookies[key]),
});

/** 연결되면 소켓을, 거부되면 connect_error의 오류를 돌려준다. origin이 null이면 Origin 헤더를 보내지 않는다. */
function connect({ cookie, origin = ORIGIN, transports = ['websocket'] }) {
  const headers = {};
  if (cookie) headers.Cookie = cookie;
  if (origin) headers.Origin = origin;
  const socket = io(baseUrl, {
    transports,
    extraHeaders: headers,
    reconnection: false,
    forceNew: true,
  });
  sockets.push(socket);
  return new Promise((resolve, reject) => {
    socket.once('connect', () => resolve(socket));
    socket.once('connect_error', (error) => {
      socket.disconnect();
      reject(error);
    });
  });
}

/** 서버가 팀 룸 입장을 마칠 때까지 잠시 기다린다. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 150));

function nextEvent(socket, event, timeout = 2000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`${event} 이벤트를 받지 못했습니다.`)),
      timeout,
    );
    socket.once(event, (payload) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
}

/** 일정 시간 동안 이벤트를 받지 않았는지 확인한다. */
function noEvent(socket, event, wait = 300) {
  return new Promise((resolve, reject) => {
    const listener = (payload) =>
      reject(new Error(`${event} 이벤트를 받으면 안 됩니다: ${payload}`));
    socket.on(event, listener);
    setTimeout(() => {
      socket.off(event, listener);
      resolve();
    }, wait);
  });
}

test('설정 기본값을 /auth/me로 주고, 설정을 바꾸면 내 모든 연결에만 알린다', async () => {
  const me = await as('owner').get('/auth/me').expect(200);
  assert.deepEqual(me.body.user.settings, {
    accentColor: 'blue',
    colorMode: 'system',
    fontSize: 'medium',
  });

  for (const body of [
    { accentColor: 'red', colorMode: 'dark', fontSize: 'large' },
    { accentColor: 'teal', colorMode: 'night', fontSize: 'large' },
    { accentColor: 'teal', colorMode: 'dark', fontSize: 'huge' },
    { accentColor: 'teal', colorMode: 'dark' },
    { accentColor: 'teal', colorMode: 'dark', fontSize: 'large', x: 1 },
  ])
    await as('owner').put('/users/me/settings').send(body).expect(400);
  await request(server)
    .put('/users/me/settings')
    .send({ accentColor: 'teal', colorMode: 'dark', fontSize: 'large' })
    .expect(401);

  const tab = await connect({ cookie: cookies.owner });
  const other = await connect({ cookie: cookies.member });
  await settle();
  const event = nextEvent(tab, 'account:changed');
  const silent = noEvent(other, 'account:changed');
  const settings = {
    accentColor: 'teal',
    colorMode: 'dark',
    fontSize: 'large',
  };
  const saved = await as('owner')
    .put('/users/me/settings')
    .send(settings)
    .expect(200);
  assert.deepEqual(saved.body.settings, settings);
  assert.deepEqual(await event, {});
  await silent;
  const after = await as('owner').get('/auth/me').expect(200);
  assert.deepEqual(after.body.user.settings, settings);
  tab.disconnect();
  other.disconnect();
});

test('닉네임을 바꾸면 팀원 화면이 다시 불러오도록 알린다', async () => {
  for (const nickname of ['가', ' 가 ', 'x'.repeat(51), 123])
    await as('member').put('/users/me').send({ nickname }).expect(400);

  const self = await connect({ cookie: cookies.member });
  const teammate = await connect({ cookie: cookies.owner });
  await settle();
  const accountEvent = nextEvent(self, 'account:changed');
  const teamEvent = nextEvent(teammate, 'team:changed');
  const saved = await as('member')
    .put('/users/me')
    .send({ nickname: '  새 닉네임  ' })
    .expect(200);
  assert.equal(saved.body.user.nickname, '새 닉네임');
  assert.deepEqual(await accountEvent, {});
  assert.deepEqual(await teamEvent, {
    teamId: team.id.toString(),
    scopes: ['team', 'assignments', 'files'],
  });
  const detail = await as('owner').get(`/teams/${team.id}`).expect(200);
  assert.ok(
    detail.body.team.members.some((member) => member.nickname === '새 닉네임'),
  );
  self.disconnect();
  teammate.disconnect();
});

test('비밀번호가 틀리거나 팀을 소유하면 탈퇴하지 못한다', async () => {
  await request(server)
    .delete('/users/me')
    .send({ password: PASSWORD })
    .expect(401);
  await as('owner').delete('/users/me').send({}).expect(400);
  const wrong = await as('owner')
    .delete('/users/me')
    .send({ password: 'wrong-password' })
    .expect(403);
  assert.equal(wrong.body.message, '비밀번호가 올바르지 않습니다.');
  const owned = await as('owner')
    .delete('/users/me')
    .send({ password: PASSWORD })
    .expect(400);
  assert.match(owned.body.message, /캡스톤 팀/);
  await as('owner').get('/auth/me').expect(200);
});

test('탈퇴하면 개인 데이터는 지우고 팀 기록은 익명으로 남긴다', async () => {
  // 탈퇴할 팀원의 개인 과제·첨부, 팀 메시지·파일, 맡은 할 일을 만든다.
  const assignment = (
    await as('member')
      .post('/assignments')
      .send({
        title: '개인 과제',
        startDate: '2026-12-01',
        dueDate: '2026-12-02',
        status: 'TODO',
      })
      .expect(201)
  ).body.assignment;
  await as('member')
    .post(`/assignments/${assignment.id}/files`)
    .attach('file', Buffer.from('개인 첨부'), 'mine.txt')
    .expect(201);
  const personalFile = await prisma.file.findFirst({
    where: { assignmentId: BigInt(assignment.id) },
  });
  await as('member')
    .post(`/teams/${team.id}/messages`)
    .send({ content: '안녕하세요' })
    .expect(201);
  await as('member')
    .post(`/teams/${team.id}/files`)
    .attach('file', Buffer.from('팀 자료'), 'team.txt')
    .expect(201);
  const teamAssignment = (
    await as('owner')
      .post(`/teams/${team.id}/assignments`)
      .send({
        title: '팀 과제',
        startDate: '2026-12-01',
        dueDate: '2026-12-05',
        status: 'TODO',
      })
      .expect(201)
  ).body.assignment;
  const task = (
    await as('owner')
      .post(`/team-assignments/${teamAssignment.id}/tasks`)
      .send({
        title: '자료 조사',
        assigneeId: users.member.id.toString(),
        status: 'TODO',
      })
      .expect(201)
  ).body.task;
  assert.equal(task.assigneeId, users.member.id.toString());

  const memberTab = await connect({ cookie: cookies.member });
  const ownerTab = await connect({ cookie: cookies.owner });
  await settle();
  const disconnected = nextEvent(memberTab, 'disconnect');
  const teamEvent = nextEvent(ownerTab, 'team:changed');

  const res = await as('member')
    .delete('/users/me')
    .send({ password: PASSWORD })
    .expect(200);
  assert.equal(res.body.message, '회원 탈퇴가 완료되었습니다.');
  assert.ok(
    res.headers['set-cookie'].some((cookie) =>
      cookie.startsWith('__Host-access_token=;'),
    ),
  );
  assert.equal(await disconnected, 'io server disconnect');
  assert.deepEqual(await teamEvent, {
    teamId: team.id.toString(),
    scopes: ['team', 'assignments', 'files'],
  });

  // 남은 토큰으로는 아무것도 할 수 없고, 다시 연결하거나 로그인할 수도 없다.
  await as('member').get('/auth/me').expect(401);
  await as('member').get('/assignments').expect(401);
  const rejected = await connect({ cookie: cookies.member }).then(
    () => assert.fail('연결되면 안 됩니다.'),
    (error) => error,
  );
  assert.equal(rejected.data?.code, 'UNAUTHENTICATED');
  await request(server)
    .post('/auth/login')
    .set('Origin', ORIGIN)
    .send({ email: 'member@example.test', password: PASSWORD })
    .expect(401);

  // 개인 과제와 첨부는 실제 파일까지 지운다.
  assert.equal(
    await prisma.assignment.count({ where: { userId: users.member.id } }),
    0,
  );
  await assert.rejects(stat(path.join(uploadDir, personalFile.fileUrl)));

  // 팀에서는 빠지고 할 일은 미배정, 메시지·파일은 "탈퇴한 사용자"로 남는다.
  const detail = await as('owner').get(`/teams/${team.id}`).expect(200);
  assert.deepEqual(
    detail.body.team.members.map((member) => member.nickname),
    ['팀장'],
  );
  const tasks = await as('owner')
    .get(`/team-assignments/${teamAssignment.id}/tasks`)
    .expect(200);
  assert.equal(tasks.body.tasks[0].assigneeId, null);
  const messages = await as('owner')
    .get(`/teams/${team.id}/messages`)
    .expect(200);
  assert.deepEqual(
    messages.body.messages.map((message) => [
      message.nickname,
      message.content,
    ]),
    [['탈퇴한 사용자', '안녕하세요']],
  );
  const files = await as('owner').get(`/teams/${team.id}/files`).expect(200);
  assert.deepEqual(
    files.body.files.map((file) => file.uploaderNickname),
    ['탈퇴한 사용자'],
  );

  // 같은 이메일로 다시 가입할 수 있다.
  await request(server)
    .post('/auth/signup')
    .send({
      email: 'member@example.test',
      password: PASSWORD,
      nickname: '다시 왔어요',
    })
    .expect(201);
  ownerTab.disconnect();
});

test('탈퇴 비밀번호는 10분에 5번까지만 시도할 수 있다', async () => {
  for (let i = 0; i < 5; i += 1)
    await as('limited')
      .delete('/users/me')
      .send({ password: 'wrong-password' })
      .expect(403);
  const blocked = await as('limited')
    .delete('/users/me')
    .send({ password: PASSWORD })
    .expect(429);
  assert.ok(Number(blocked.headers['retry-after']) > 0);
  await as('limited').get('/auth/me').expect(200);
});
