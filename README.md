# client

동꾸북 클라이언트 — iPad · 안드로이드 태블릿 앱.

## 로컬 실행

Node.js 24.24.0과 npm을 사용합니다.

```sh
nvm install
nvm use
npm ci
npm run dev
```

터미널에 표시된 주소에서 동꾸북 화면을 확인합니다.
`npm run typecheck`로 타입을 검사하고, `npm run build`로 타입 검사와 배포용 빌드를 실행합니다.

## 공통 환경

[팀 가이드](https://github.com/dongkkubook/docs/blob/main/planning/team-guide.md)와 [ADR-01](https://github.com/dongkkubook/docs/blob/main/adr/adr-01-client-engine.md)의 검증 대상 구성을 사용합니다.
[팀 버전표](https://github.com/dongkkubook/docs/blob/main/planning/client-baseline.md)에 맞춰 Node 24.24.0, npm 11.21.3을 사용합니다. 패키지 버전은 package.json과 package-lock.json을 함께 관리합니다.

- React Router는 History API를 사용합니다. 화면별 경로는 아직 지정하지 않았습니다.
- 공용 Zustand 값은 profile, voiceId, safetyMode입니다. 상세 타입은 서버 계약 확정 후 연결합니다.
- 디자인 토큰은 Figma 변수와 같은 이름으로 tokens.css에 정의합니다.
- Capacitor 8.7.2는 dist를 앱에 포함합니다. 네이티브 플랫폼과 실기기 검증은 아직 진행하지 않았습니다.

## 서버 테스트 토큰

`.env.local`에 `VITE_API_BASE_URL`을 설정합니다. 로컬 서버는 `http://localhost:8000`, 배포 서버는 팀에서 확인한 HTTPS 주소만 사용합니다. `/v1`이나 Swagger 경로는 붙이지 않습니다. 변경 후 개발 서버를 재시작합니다. 공유 계정에서 삭제를 시험하지 않습니다.

로그인을 만들기 전까지 서버는 팀이 함께 쓰는 토큰으로 잠겨 있음. `.env.example`을 `.env.local`로 복사해 토큰을 적고, 코드에서는 `src/api/testToken.ts`를 씀.

- 이 레포는 공개라서 코드에 적으면 바로 노출됨. 커밋 훅과 CI가 찾아서 막음
- `npm run build`로 만든 앱에는 토큰이 들어가지 않음. 팀 태블릿에서 확인할 때만 `npm run build:team`을 쓰고, 그 앱은 팀 밖에 주지 않음
- 토큰을 푸시했다면 지워도 기록에 남으므로, 서버 담당에게 알려 새 토큰으로 바꿈

## 코드 검사

PR과 main 푸시에서 .nvmrc 기준으로 `npm ci` 후 아래 명령을 순서대로 실행합니다.

- `npm run lint`로 ESLint와 typescript-eslint 권장 규칙을 검사합니다. 빌드 결과물과 자동 생성된 src/api/schema.d.ts는 제외합니다.
  - 조건문이나 반복문 안에서 Hook을 호출하면 실패하고, useEffect 의존성 누락은 경고만 표시합니다.
- `npm test`로 jsdom 환경에서 Vitest를 한 번 실행합니다.
- `npm run build`로 TypeScript 검사 후 배포용 파일을 생성합니다.

## API 타입 갱신

로컬 FastAPI 서버를 8000번 포트로 실행한 뒤 `npm run api:types`로 `src/api/schema.d.ts`를 갱신합니다.

## 작업 규칙

- 커밋·이슈·PR 제목은 `[머릿말] 제목` 형식
  - 머릿말: `[Feat]` `[Fix]` `[Refactor]` `[Test]` `[Docs]` `[Chore]` `[CI]`
  - 예: `[Feat] 마스코트 업로드 API 추가`
- 브랜치 이름은 `머릿말 소문자/설명` 형식, 소문자·숫자·하이픈만 사용
  - 예: `feat/mascot-upload`, `fix/12-stt-timeout`
- main에 직접 push하지 않고 PR로 올림. merge는 squash만 가능하며 PR 제목이 main의 커밋 제목이 됨
- merge 전에 2명의 승인을 받음
- PR에서 추가한 줄이 400줄을 넘으면 경고, 800줄을 넘으면 검사 실패
  - `package-lock.json`, `src/api/schema.d.ts`, `public/assets/`, svg 파일은 세지 않음
  - 나누기 어려우면 본문에 이유를 적고 `large-pr` 라벨을 붙임
- 형식이 틀린 이슈는 자동으로 닫힘. 제목을 고치면 다시 열림
- API 키는 코드에 넣지 않고 `.env`에 둠. PR과 main push마다 gitleaks가 커밋 기록 전체를 검사함
- clone 후 한 번 실행해서 커밋 제목과 토큰을 검사하는 훅을 켬

  ```sh
  git config core.hooksPath .githooks
  ```
