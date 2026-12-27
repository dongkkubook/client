# 아이 모드 (`/`)

## 화면을 넘길 때 누가 맡나

| 맡는 것 | 하는 일 | 파일 |
| --- | --- | --- |
| JSON 흐름 | 아이 모드 **안**에서 화면 넘기기, 알림, 음악 버튼. 바깥 화면은 `open`으로 이름만 부르고 주소는 모름 | `data/flow.json`, `data/flow.patch.json`, `flow/guide.ts` |
| `KidMode` | `open`을 받아 props 함수로 밖에 알림. 라우터를 직접 쓰지 않음 | `kidEngine.ts`, `KidMode.tsx` |
| 라우터 (`App`) | 주소를 정하고 바깥 화면을 염. 부모 모드는 `KidMode`를 둔 채 같은 주소 위에 팝업으로 얹고, `/draw`처럼 별도 주소로 떠날 때만 `KidMode`가 사라지며 three.js 홈과 타이머를 치움 | `src/App.tsx` |

기준은 하나임. **Figma 층 그림으로 재생하는 화면과 홈, 이야기 장면은 JSON 흐름, React로 만든 화면은 `App`이 엶.** 부모 모드는 연 아이 화면 위에 팝업으로 띄우므로 아이 화면과 3D 홈 캔버스가 그대로 남아 계속 움직임. 별도 주소로 떠나는 React 화면일 때만 `KidMode`가 내려가며 3D 캔버스를 치움.

시작 화면과 홈의 자물쇠는 `parentGate`를 통해 매번 보호자 확인을 아이 화면 위 팝업으로 연다. 팝업이 열린 동안 아이 화면은 계속 움직이지만 눌리지 않으며, 닫히면 다시 불러오지 않고 원래 화면으로 바로 돌아간다.

## 예시: 홈의 "내가 만들어요!"에서 React 그림판 열기

아직 없는 코드임. 이름과 주소(`drawing`, `/draw`)는 그림판을 붙이는 PR에서 정함.

1. `data/flow.patch.json`의 `replace`에서 홈(`685:17038`)의 이젤 연결을 바꾸고, `layers/screens/home.ts`의 `HOME_LOCKED`에서 `내가 만들어요!`를 뺌

   ```json
   "685:17044": [{ "t": { "type": "ON_CLICK" }, "a": [{ "open": "drawing" }] }]
   ```

2. `data/types.ts`와 `flow/guide.ts`의 `open` 타입에 `'drawing'`을 더함
3. `kidEngine.ts`의 `open`에서 이름을 보고 `onOpenDrawing`을 부르고, `KidMode`의 props에도 더함
4. `src/App.tsx`에서 주소를 이음

   ```tsx
   <Route path="/*" element={<KidMode onOpenParentGate={…} onOpenDrawing={() => navigate('/draw')} />} />
   <Route path="/draw" element={<DrawingPage onDone={() => navigate('/')} />} />
   ```

**그 PR에서 함께 정할 것**

- 돌아올 때 여는 화면: 별도 주소(`/draw`)로 떠나면 `KidMode`가 내려가고 `/`로 돌아올 때 로딩부터 시작함. 홈으로 바로 돌아오려면 처음 열 화면을 넘기거나, 부모 모드처럼 팝업으로 띄워 아이 화면을 유지할지 함께 정함
- 넘겨줄 값: 고른 이야기나 그린 그림은 주소에 넣지 않고 `src/stores/`에 둠

## 내 친구의 친구 수

저장 기능이 없어 지금은 누구에게나 예시 친구 3명이 보임(`data/friendPicks.ts`의 `FRIENDS`). 개발 중에는 주소 뒤에 `?friends=1`처럼 붙여 1~3명을 볼 수 있음.

## 이야기 장면(`stages/story`)

이야기의 사건(SCR-47), 질문(SCR-46), 구름(SCR-06A·B·C), 장면 꾸미기(SCR-07A)는 배경·주인공·구름만 `stages/story`가 그리고, 버튼과 글은 지금처럼 층으로 얹음. 앞뒤 장면이 같은 그림에서 끊기지 않게 이어져야 해서 라우터로 옮기지 않고 `KidMode` 안의 층 뒤에 무대를 깖.

| 하는 일 | 파일 |
| --- | --- |
| 장면의 그림과 움직임 | `src/stages/story/scenes/brokenBridge.ts`(사건, 질문), 같은 폴더의 `cloudRiver.ts`(구름, 장면 꾸미기) |
| 무대를 언제 준비하고, 멈추고, 치울지 | `layers/screens/storyStageControl.ts` |
| 무대가 그리는 층을 빼고 나머지를 그림 | `layers/player.ts`의 `drawn` |

- 첫 장면(SCR-45)의 책이 다 펼쳐지면 홈의 3D 캔버스를 먼저 치운 뒤 이야기 무대를 멈춘 채 준비함. 나가기 확인이나 멈춤 커튼이 열리면 홈을 뒤에서 다시 짓고, 이야기로 돌아가면 다시 치움. 사건으로 넘어갈 때 첫 장면의 그림만 걷어 내고 질문도 같은 무대를 이어 씀.
- 구름 화면은 `data/clouds.ts`가 동화 세 편마다 네 장(`<질문 id>-cloud`, `-last`, `-open`, `-play`)씩 만듦. 네 장이 `cloudRiver.ts`의 한 장면을 이어 쓰고, 손길(`layers/input.ts`의 `bindRub`, `layers/player.ts`의 `rub`)이 장면의 모습을 바꿈. 구름이 없는 곳만 만져도 가까운 구름이 하나씩 걷혀 막히지 않음.
- 다른 무대에서 구름으로 갈 때는 준비하는 동안 지금 장면을 같은 모습의 그림으로 가려 둠(`layers/player.ts`의 `cover`).
- 구름의 12초는 그림이 준비되는 시간을 흉내 낸 값임. 서버가 그림을 만들면 `data/clouds.ts`의 `WAIT.cloud` 대신 준비됐다는 소식으로 바꾸면 됨. 도와주러 온 친구는 지금 파란 고래이고, `storyStageControl.ts`의 `riverOf`에서 `friend`만 바꾸면 아이가 그린 그림이 나옴.
- 나가기 확인이 떠 있는 동안에는 무대가 멈춤. 태블릿을 세워 들거나 앱을 나가 있는 동안에는 첫 장면부터 질문까지 저절로 넘어가는 시간과 글도 함께 멈추고, 돌아오면 남은 만큼 이어 감(`KidMode.tsx`의 `away`). 이야기를 떠나면 새 화면이 다 덮은 뒤에 치움.
- WebGL을 못 쓰거나, 그림을 못 불러오거나, 9초 안에 준비되지 않으면 `screens.json`의 Figma 그림으로 보여 줌. 다음 화면은 길잡이의 타이머가 넘기므로 무대가 멈춰도 갇히지 않음.
- 말하기(SCR-05)도 질문의 무대를 그대로 이어 씀.
- 장면을 더할 때는 Figma 자료를 `screens.json`에 넣고, `storyStageControl.ts`에서 어느 배경을 어느 장면으로 바꿀지 정하면 됨.

## 이야기 속 그리기(`drawing-engine`)

질문(SCR-46)의 "그릴래!"를 누르면 나오는 그리기(SCR-36, 04, 68, 37)는 Figma 층을 그대로 쓰되, 정말로 그릴 수 있게 자료를 읽을 때 층과 연결을 바꿈.

| 하는 일 | 파일 |
| --- | --- |
| 도구·색 조각, 누를 곳, 뒤로 확인(SCR-68C), 동화별 쪽지 | `data/drawScreens.ts` |
| 그림 한 장을 쥐고, 도구를 받고, 그림에 맞는 화면으로 옮김 | `layers/screens/drawBoard.ts` |
| "다 했어요!"를 언제 보여 줄지 | `layers/screens/recognize.ts` |
| 도구의 모습 | `layers/screens/drawTools.ts`, `drawArt.ts` |

- 화면은 그림을 따라감: 첫 획을 그으면 그린 화면, 다 되돌리면 그리기 전, 새 종이로 지우면 지운 직후. 배경이 같아 층을 이어 쓰므로 긋는 도중에 바뀌어도 선이 끊기지 않음.
- 그림은 그리기 화면, 두 확인 화면, 말하기에 다녀오는 동안 쥐고 있고, 다른 화면으로 가면 버림. "다 했어요!"를 누르면 고른 동화의 구름으로 가고(`data/clouds.ts`의 `linkClouds`), 이때도 버림. 구름과 책에 아이의 그림을 보여 줄 때는 `drawBoard.ts`의 `enter`에서 그림을 언제까지 쥐고 있을지 정하면 됨.
- 그리다가 "말할래!"를 누르면 고른 동화의 말하기로 가고, 뒤로를 누르면 그리던 화면으로 돌아옴(`drawScreens.ts`의 `linkTalks`).
- "다 했어요!"는 그림을 알아볼 수 있을 때만 보임. AI가 붙기 전이라 지금은 그린 양으로 판단함. AI를 붙일 때는 `Recognizer` 하나를 만들어 `createJudge`에 넘기면 됨.

## 이야기 속 말하기

질문의 "말할래!"를 누르면 내 차례(SCR-05A), 큰 마이크를 누르면 말하는 중(SCR-05B)이 됨. Figma에는 공룡 이야기의 그림 한 벌뿐이라, `data/talk.ts`가 장면마다 그 장면의 배경과 주인공 위에 얹은 화면을 만듦(`<장면 id>-turn`, `<장면 id>-talking`). "말할래!"의 연결이 SCR-05A를 가리키는 화면이면 어디든 붙고, 뒤로를 누르면 들어온 화면으로 돌아감.

진짜 마이크는 `layers/microphone.ts`가 맡고, 막대와 스프링 계산은 `layers/screens/micBars.ts`에 있음. 큰 마이크를 누르면 마이크가 켜진 뒤에 말하는 중으로 넘어가고, 말하는 중을 떠나거나 앱을 나가고 화면을 세워 둘 때(`hold`), 또는 엔진을 치울 때 바로 끄며 저절로 다시 켜지 않음. 권한을 거절하거나 마이크를 쓸 수 없으면 알림을 띄우고 그리기 화면으로 보냄(그리다가 왔으면 그리던 그림과 화면을 유지함). 브라우저는 `https`나 `localhost`에서만 마이크를 열어 주며, 지금은 음량으로 막대·고리·원반을 움직일 뿐 녹음하거나 서버로 보내지는 않음.

## 홈을 그림으로 보여 주는 때

로딩 막대는 나머지 그림보다 먼저 나와 준비를 기다림. 마을 그림, 홈, 시작 화면의 그림이 모두 준비돼야 끝까지 차고 시작 버튼이 나옴(`layers/player.ts`의 `waitsFor`, `layers/screens/loading.ts`).

WebGL을 못 쓰거나, 조각 그림을 못 불러오거나, 9초(`layers/screens/home.ts`의 `PREPARE_TIMEOUT`) 안에 준비되지 않으면 three.js 대신 Figma 그림으로 된 홈을 보여 줌.

## 내 책의 책 수

아이를 고른 상태면 `useKidBooks.ts`가 서버에서 그 아이의 완성 동화를 받아 `kidEngine.setBooks`로 넘기고, 부모 팝업이 닫힐 때, 홈을 드나들 때, 인터넷이 다시 연결될 때 다시 읽음. 아이를 고르지 않았을 때만 `data/myBooks.ts`의 예시 책 12권이 보임.

개발 중에는 아이를 고르지 않은 상태에서 주소 뒤에 `?books=0`처럼 붙여 다른 권수를 볼 수 있음. 0권이면 홈의 책장이 빈 책장(SCR-17)으로 감.

## 완성 책의 동화

책의 표지, 그림, 글은 고른 동화의 주인공(빨간 모자, 막내 돼지, 거북이)으로 바뀜(`data/storyBook.ts`의 `withTale`). 화면은 한 벌이고 그림 이름 뒤에만 `-hood`, `-pig`, `-turtle`이 붙음. 개발 중에는 `/SCR-08A?tale=1`처럼 붙여 빨간 모자(1), 막내 돼지(2), 거북이(3)의 책을 볼 수 있음.

도와준 새 친구는 지금 파란 고래로 정해 둠. 아이가 그린 그림이 저장되면 둘째 장과 "내가 그린 친구"의 고래를 그 그림으로 바꿔야 함.
