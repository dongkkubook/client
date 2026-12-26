# 아이 모드 (`/kid`)

## 화면을 넘길 때 누가 맡나

| 맡는 것 | 하는 일 | 파일 |
| --- | --- | --- |
| JSON 흐름 | 아이 모드 **안**에서 화면 넘기기, 알림, 음악 버튼. 바깥 화면은 `open`으로 이름만 부르고 주소는 모름 | `data/flow.json`, `data/flow.patch.json`, `flow/guide.ts` |
| `KidStage` | `open`을 받아 props 함수로 밖에 알림. 라우터를 직접 쓰지 않음 | `kidApp.ts`, `KidStage.tsx` |
| 라우터 | 주소를 정하고 화면을 바꿈. `/kid`를 떠나면 `KidStage`가 사라지며 three.js 홈과 타이머를 치움 | `src/App.tsx` |

기준은 하나임. **Figma 층 그림으로 재생하는 화면과 홈은 JSON 흐름, React나 `stage-engine`으로 만든 화면은 라우터가 엶.** 떠날 때 홈의 3D 캔버스를 치우므로 두 무대가 함께 돌지 않음.

시작 화면과 홈의 자물쇠는 `parentGate`를 통해 매번 보호자 확인을 연다. 취소하면 진입한 아이 화면으로 돌아간다.

## 예시: 홈의 "내가 만들어요!"에서 React 그림판 열기

아직 없는 코드임. 이름과 주소(`drawing`, `/draw`)는 그림판을 붙이는 PR에서 정함.

1. `data/flow.patch.json`의 `replace`에서 홈(`685:17038`)의 이젤 연결을 바꿈

   ```json
   "685:17044": [{ "t": { "type": "ON_CLICK" }, "a": [{ "open": "drawing" }] }]
   ```

2. `data/types.ts`와 `flow/guide.ts`의 `open` 타입에 `'drawing'`을 더함
3. `kidApp.ts`의 `open`에서 이름을 보고 `onOpenDrawing`을 부르고, `KidStage`의 props에도 더함
4. `src/App.tsx`에서 주소를 이음

   ```tsx
   <Route path="/kid/*" element={<KidStage onOpenParentGate={…} onOpenDrawing={() => navigate('/draw')} />} />
   <Route path="/draw" element={<DrawingPage onDone={() => navigate('/kid')} />} />
   ```

`stage-engine` 장면도 같음. 4번에서 `<PaperStage scene={…} />`가 있는 화면을 이으면 됨.

**그 PR에서 함께 정할 것**

- 돌아올 때 여는 화면: 지금 `/kid`는 늘 로딩부터 시작함. 홈으로 바로 돌아오려면 처음 열 화면을 넘기는 길이 필요함
- 넘겨줄 값: 고른 이야기나 그린 그림은 주소에 넣지 않고 `src/stores/`에 둠

## 내 친구의 친구 수

저장 기능이 없어 지금은 누구에게나 예시 친구 3명이 보임(`data/friendPicks.ts`의 `FRIENDS`). 개발 중에는 주소 뒤에 `?friends=1`처럼 붙여 1~3명을 볼 수 있음.

## 홈을 그림으로 보여 주는 때

로딩 막대는 나머지 그림보다 먼저 나와 준비를 기다림. 마을 그림, 홈, 시작 화면의 그림이 모두 준비돼야 끝까지 차고 시작 버튼이 나옴(`layers/player.ts`의 `waitsFor`, `layers/screens/loading.ts`).

WebGL을 못 쓰거나, 조각 그림을 못 불러오거나, 9초(`layers/screens/home.ts`의 `PREPARE_TIMEOUT`) 안에 준비되지 않으면 three.js 대신 Figma 그림으로 된 홈을 보여 줌.

## 내 책의 책 수

책장에 꽂힌 책과 홈의 숫자는 모두 `data/books.ts`의 목록에서 나옴. 저장 기능이 없어 지금은 누구에게나 예시 책 12권이 보임. 저장된 책이 생기면 `KidStage.tsx`에서 `createKidApp`에 넘기는 `books`만 바꾸면 됨.

개발 중에는 주소 뒤에 `?books=0`처럼 붙여 다른 권수를 볼 수 있음. 0권이면 홈의 책장이 빈 책장(SCR-17)으로 감.
