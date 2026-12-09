import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import SystemThemeListener from "@/components/system-theme-listener";
import { appearanceBootScript } from "@/lib/appearance";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "모아",
  description: "개인 과제와 팀 활동을 관리하는 공간",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="ko"
      data-theme="light"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      // 화면 설정 스크립트가 React보다 먼저 data-* 속성을 바꾼다.
      suppressHydrationWarning
    >
      <head>
        {/* 그리기 전에 실행된다. 클라이언트 렌더에서는 실행하지 않는 text/plain으로 두어 React 경고를 피한다. */}
        <script
          type={
            typeof window === "undefined" ? "text/javascript" : "text/plain"
          }
          suppressHydrationWarning
          dangerouslySetInnerHTML={{ __html: appearanceBootScript }}
        />
      </head>
      <body className="min-h-full flex flex-col">
        <SystemThemeListener />
        {children}
      </body>
    </html>
  );
}
