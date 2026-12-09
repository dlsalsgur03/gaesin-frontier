/** 검색어가 비었거나, 공백으로 나눈 모든 낱말이 주어진 글 중 하나에 들어 있으면 true. 대소문자는 구분하지 않는다. */
export function matchesSearch(
  query: string,
  ...texts: (string | null | undefined)[]
) {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const haystack = texts
    .filter((text): text is string => Boolean(text))
    .join("\n")
    .toLowerCase();
  return words.every((word) => haystack.includes(word));
}
