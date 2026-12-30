/**
 * 로그인을 만들기 전까지 쓰는 서버 테스트 토큰. `.env.local`의 VITE_TEST_TOKEN에 적음.
 *
 * VITE_로 시작하는 값은 앱 파일에 글자 그대로 들어감. 그래서 `npm run build`에서는 읽지 않음.
 * 팀 태블릿에서 확인할 앱은 `npm run build:team`으로 만들고, 팀 밖에 주지 않음.
 */
export const testToken: string | undefined =
  import.meta.env.MODE === 'production' ? undefined : import.meta.env.VITE_TEST_TOKEN
