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

- 앱의 주소는 `/` 하나입니다. 부모 모드는 주소를 바꾸지 않고 팝업으로 엽니다. 개발 중에는 `/SCR-22`처럼 화면 번호를 붙여 바로 열 수 있습니다.
- 공용 Zustand 값은 `src/stores/session.ts`에 있습니다. 고른 아이, 목소리, 안전 단계, 아이별 내 친구, 서버 반영을 기다리는 변경입니다.
- 디자인 토큰은 Figma 변수와 같은 이름으로 tokens.css에 정의합니다.
- Capacitor 8.7.2는 dist를 앱에 포함합니다. Android 프로젝트는 `android/`에 있고, iOS는 아직 없습니다.

## 폴더 안내

`src/` 아래 주요 폴더와 역할입니다.

| 폴더 | 하는 일 | 그리는 방법 |
| --- | --- | --- |
| `src/stages/home` | 책이 펼쳐지는 입체 홈 무대를 담당합니다. | Three.js |
| `src/stages/story` | 동화 사건·질문·말하기 장면의 배경과 주인공 무대를 담당합니다. | Three.js |
| `src/drawing-engine` | 붓·지우개·칠하기 그리기 엔진입니다. 이야기 속 그리기와 친구 그리기·오리기가 함께 씁니다. | HTML5 2D 캔버스 |
| `src/app` | 기능을 모아 앱으로 조립합니다. 기능을 모두 가져올 수 있는 곳은 여기뿐입니다. | React와 HTML 층 (무대는 뒤에 둠) |
| `src/screen-player` | 화면을 띄우고, 넘기고, 움직이는 도구입니다. 어떤 기능인지는 모릅니다. | HTML 층 |
| `src/figma` | Figma에서 뽑은 화면 자료와 화면 번호입니다. 번호는 `ids.ts`에만 적습니다. | 없음 |
| `src/features/drawing` | 이야기 속 그리기와 친구 그리기가 함께 쓰는 도화지, 도구, 화면입니다. | HTML 층과 2D 캔버스 |
| `src/features/friends` | 내 친구 화면과 "내가 만들어요!"의 주인공입니다. 친구 고르기, 그리기, 오리기, 바꾸기와 주인공 이름 붙이기를 맡습니다. | HTML 층과 2D 캔버스 |
| `src/features/home` | 로딩, 시작, 아이 홈 화면입니다. 입체 홈(`src/stages/home`)을 준비하고 띄웁니다. | HTML 층 (무대는 뒤에 둠) |
| `src/features/minigames` | 로딩을 기다리며 하는 놀이를 놀이마다 폴더로 둡니다. 지금은 `clouds`(구름 걷어 내기)가 있습니다. | Three.js 층과 HTML 층 |
| `src/features/shelf` | 내 책장과, 책을 꺼내 펼치고 넘기는 화면입니다. | HTML 층 |
| `src/features/story` | 이야기 고르기, 이야기 진행, 말하기, 읽어 주기입니다. 서버와 이야기를 만들고, 무대(`src/stages/story`)를 준비하고 띄웁니다. | HTML 층 (무대는 뒤에 둠) |
| `src/features/parent` | 보호자 확인, 로그인, 온보딩, 프로필, 목소리, 책장, 설정 화면입니다. | React (HTML·SVG) |
| `src/components/paper` | 종이 스타일 공통 UI, 비율 맞춤 쉘, 세로 회전 안내입니다. | React (HTML·CSS·SVG) |
| `src/api` | OpenAPI 타입, API 요청 래퍼, 이야기·말 알아듣기·책·자녀 프로필·동의 요청, 인터넷 끊김 판단, 고유 번호 만들기, 개발용 테스트 토큰을 둡니다. | - |
| `src/native` | 기기 기능을 씁니다. 이야기와 이름 짓기가 함께 쓰는 마이크(녹음, 말 시작 알아채기), 소셜 로그인 창, 암호화된 로그인 저장소가 있습니다. | - |
| `src/stores` | 공용 Zustand 세션 상태와 이어서 할 아이를 고르는 규칙을 둡니다. | - |
| `src/styles` | Tailwind 진입점, 팝업 스타일, Figma 디자인 토큰을 둡니다. | - |

`src/features` 안의 기능끼리는 서로 가져다 쓰지 않습니다. 예외는 `eslint.config.js`의 `uses`에 적습니다. 함께 쓰는 코드는 `src/api`, `src/stores`, `src/components`, `src/screen-player`, `src/figma`, `src/native`에 둡니다. 어기면 `npm run lint`가 실패합니다.

무대·화면 컴포넌트의 차이는 다음과 같습니다.

- `StoryStage` (`src/stages/story/StoryStage.tsx`): `stage.ts`의 동화 장면 무대를 감싸는 React 컴포넌트입니다.
- `homeStage` (`src/stages/home/homeStage.ts`): React 없이 동작하는 입체 홈 무대이며, 동화를 보는 동안에는 캔버스를 치웁니다.
- `Play` (`src/app/Play.tsx`): `app/engine.ts`와 HTML 층을 감싸고, `StoryStage`와 홈 무대를 뒤에 두는 React 컴포넌트입니다.

아래 빈 폴더(`.gitkeep`)는 기능 추가 시 사용할 자리입니다.

- `src/features/relay`: 로컬 릴레이 동화 화면과 기능을 둡니다.

## 서버 테스트 토큰

`.env.local`에 `VITE_API_BASE_URL`을 설정합니다. 로컬 서버는 `http://localhost:8000`, 배포 서버는 팀에서 확인한 HTTPS 주소만 사용합니다. `/v1`이나 Swagger 경로는 붙이지 않습니다. 변경 후 개발 서버를 재시작합니다. 공유 계정에서 삭제를 시험하지 않습니다.

로그인하지 않고 더미 데이터로 볼 때는 팀이 함께 쓰는 토큰을 씀. `.env.example`을 `.env.local`로 복사해 토큰을 적고, 코드에서는 `src/api/testToken.ts`를 씀.

- 이 레포는 공개라서 코드에 적으면 바로 노출됨. 커밋 훅과 CI가 찾아서 막음
- `npm run build`로 만든 앱에는 토큰이 들어가지 않음. 팀 태블릿에서 확인할 때만 `npm run build:team`을 쓰고, 그 앱은 팀 밖에 주지 않음
- 토큰을 푸시했다면 지워도 기록에 남으므로, 서버 담당에게 알려 새 토큰으로 바꿈

## 태블릿에 설치

JDK 21과 Android SDK(Android Studio에 포함)가 필요하고, `JAVA_HOME`과 `ANDROID_HOME`에 그 위치를 적어 둡니다. `.env.local`에는 배포 서버 주소를 적습니다. 태블릿의 `localhost`는 PC가 아니라 태블릿 자신입니다.

1. 태블릿에서 개발자 옵션의 USB 디버깅을 켜고 PC에 연결합니다.
2. 화면을 빌드해 Android 프로젝트에 넣습니다.

   ```sh
   npm run build:team
   npx cap sync android
   ```

3. `npx cap run android`로 연결한 태블릿을 골라 설치하고 실행합니다.

- 화면 코드를 고치면 2번부터 다시 함. `android/`에 복사된 화면은 커밋되지 않음
- 이렇게 만든 앱에는 테스트 토큰이 들어 있으므로 팀 밖에 주지 않음

## 웹 주소

`main`에 합치면 몇 분 안에 https://dongkkubook.mom 에 올라감([deploy-web.yml](.github/workflows/deploy-web.yml)). 운영 서버를 쓰고, 테스트 토큰은 들어 있지 않아 로그인해야 함.

## 코드 검사

PR과 main 푸시에서 .nvmrc 기준으로 `npm ci` 후 아래 명령을 순서대로 실행합니다.

- `npm run lint`로 ESLint와 typescript-eslint 권장 규칙을 검사합니다. 빌드 결과물, `android/`, 자동 생성된 `src/api/schema.d.ts`는 제외합니다.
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
- `dev`와 `main`에 직접 push하지 않고 PR로 올림. 작업 PR은 `dev`로 보냄. merge는 squash만 가능하며 PR 제목이 커밋 제목이 됨
- merge 전에 1명의 승인을 받음
- PR에서 추가한 줄이 400줄을 넘으면 경고, 800줄을 넘으면 검사 실패
  - `package-lock.json`, `src/api/schema.d.ts`, `public/assets/`, svg 파일은 세지 않음
  - 나누기 어려우면 본문에 이유를 적고 `large-pr` 라벨을 붙임
- 형식이 틀린 이슈는 자동으로 닫힘. 제목을 고치면 다시 열림
- API 키는 코드에 넣지 않고 `.env.local`에 둠. PR과 main push마다 gitleaks가 커밋 기록 전체를 검사함
- clone 후 한 번 실행해서 커밋 제목과 토큰을 검사하는 훅을 켬

  ```sh
  git config core.hooksPath .githooks
  ```

## 자유동화 놀이 PoC

`npm run dev -- --host localhost --port 5173 --strictPort`로 실행한 뒤 [팀 연결 화면](http://localhost:5173/free-play?team=1)을 연다. 팀 서버가 허용하는 브라우저 출처는 `http://localhost:5173`이다. 기본 동꾸북은 기존 주소에서 열리며 배포용 빌드에 PoC를 포함할 때만 `VITE_FREE_PLAY_POC=1`을 설정한다.

1. **팀 AI 연결 → 아이 프로필 → 이야기 만들기 → 모험 시작**을 누른다. 기존 로그인과 보호자 AI 이용 동의가 필요하다. 모험을 시작하면 선택한 프로필에 실제 책이 생긴다. **내 책장**에서 미완성 책을 이어 만들거나 완성한 책을 다시 읽을 수 있다.
2. 팀 모드는 기존 `VITE_API_BASE_URL`과 동꾸북의 인증을 사용한다. 브라우저가 기존 `/v1/children`, `/v1/stories`, `/v1/scenes` 경로로 요청하면 팀 백엔드와 워커가 AI를 호출한다. 이 경로에서는 Mac에서 8000이나 8100 포트를 열 필요가 없다. 실제 AI 응답은 팀의 AI 설정과 GPU 상태에 달려 있다. 서버가 대체 대본을 반환할 수도 있다.
3. 현재 자유동화는 12장이다. 2·4·7·9장에서 장소, 친구, 문제 해결, 귀환을 묻는다. 그림과 설명을 함께 보내거나 음성 인식 결과를 확인하고 보낼 수 있다. 장면이 준비되면 앱이 답의 동작, 서버가 돌려준 대사와 효과, 앞에서 한 놀이를 참고해 14종 중 하나를 고른다. 서버가 준비한 그림이 늦게 오면 진행 중인 무대에 반영한다.
4. 서버에 저장되는 내용은 동꾸북의 기존 동화와 그림이다. 놀이 종류와 점수, 중간 조작 상태는 저장하지 않는다. 다시 읽을 때는 저장된 장면으로 놀이를 고르므로 처음과 달라질 수 있다.

[기기 모드](http://localhost:5173/free-play)는 탭 안에서 9장짜리 이야기를 만든다. 입력을 서버에 보내지 않으며, 새로고침하면 기기 모드의 책이 사라진다. **놀이방**에서는 14가지 놀이를 따로 실행할 수 있다.
