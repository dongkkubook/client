# client

동꾸북 클라이언트 — iPad · 안드로이드 태블릿용 React + three.js 웹앱.

## 구성

| 항목 | 내용 |
|---|---|
| 런타임 | Node.js 24 (npm, `package-lock.json`으로 버전 고정) |
| 프레임워크 | React 19, TypeScript, Vite |
| 3D / 2.5D 무대 | three.js |
| 라우팅 · 스타일 | React Router, Tailwind CSS v4 (`src/styles/tokens.css` 디자인 토큰 분리) |
| 검사 | ESLint, TypeScript (`tsc --noEmit`), Vitest + Testing Library |

## 폴더 구조 및 파트 소유권

```text
public/
└── assets/                 # 무대 프리팹·질감·이펙트·오디오 에셋 (Art Director)
src/
├── styles/
│   └── tokens.css          # Figma 디자인 토큰 (Art Director)
├── stage-engine/           # 순수 TS 2.5D 종이 무대 엔진 (Engine & AI Core)
├── canvas-engine/          # 2D 드로잉 코어 (Engine & AI Core)
├── native/                 # Capacitor 네이티브 브릿지: OAuth·녹음 등 (Backend·Infra·Native)
├── components/
│   └── paper/              # 공용 종이 UI 컴포넌트 (Frontend·부모 모드 및 확장 UI)
├── features/
│   ├── kid/                # 아이 모드 UI: W-01~06, W-10~17, W-26~27 (PM + 아이 모드 UI)
│   ├── parent/             # 부모 모드: W-18~25, W-28 (Frontend·부모 모드 및 확장 UI)
│   ├── minigames/          # 로딩 미니 게임 2종: W-14~15 (Frontend·부모 모드 및 확장 UI)
│   └── relay/              # 로컬 릴레이 동화: W-07~09 (Frontend·부모 모드 및 확장 UI)
└── test/
    └── setup.ts            # Vitest + Testing Library 초기 설정
```

| 경로 | 담당 파트 |
|---|---|
| `src/stage-engine/`, `src/canvas-engine/` | Engine & AI Core (양웅진) |
| `src/native/`, `ios/`, `android/` | Backend · Infra · Native Bridge (조성준) |
| `src/features/kid/` | PM + 아이 모드 UI (이성현) |
| `src/components/paper/`, `src/features/parent/`, `src/features/minigames/`, `src/features/relay/` | 프론트엔드 · 부모 모드 및 확장 UI (이승재) |
| `public/assets/`, `src/styles/tokens.css` | Art Director (류선우) |

## 로컬 실행

Node.js 22.12 이상(권장: Node.js 24 LTS)과 npm이 필요함.

```sh
npm install             # 최초 1회 또는 의존성 변경 시
npm run dev             # 개발 서버 실행 (http://localhost:5173)
```

검사·테스트·빌드는 아래 명령으로 실행함.

```sh
npm run lint            # ESLint 검사
npm run typecheck       # TypeScript 타입 검사 (tsc --noEmit)
npm test                # Vitest 1회 실행 (CI와 동일)
npm run test:watch      # Vitest 감시 모드
npm run build           # 타입 검사 + 프로덕션 빌드 (dist/)
```

PR을 올리면 CI가 같은 검사(`npm ci`, lint, typecheck, test, build)를 자동으로 돌림.

## 작업 규칙

- 커밋·이슈·PR 제목은 `[머릿말] 제목` 형식 (콜론 금지)
  - 머릿말: `[Feat]` `[Fix]` `[Refactor]` `[Test]` `[Docs]` `[Chore]` `[CI]`
  - 예: `[Feat] 마스코트 업로드 API 추가`
- 브랜치 이름은 `머릿말 소문자/설명` 형식, 소문자·숫자·하이픈만 사용
  - 예: `feat/mascot-upload`, `fix/12-stt-timeout`
- main에 직접 push하지 않고 PR로 올림. merge는 squash만 가능하며 PR 제목이 main의 커밋 제목이 됨
- 형식이 틀린 이슈는 자동으로 닫힘. 제목을 고치면 다시 열림
- API 키는 코드에 넣지 않고 `.env`에 둠. PR과 main push마다 gitleaks가 커밋 기록 전체를 검사함
- clone 후 한 번 실행해서 커밋 제목 검사 훅을 켬

  ```sh
  git config core.hooksPath .githooks
  ```
