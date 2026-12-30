# 아이 모드 (`/`)

## 화면을 넘길 때 누가 맡나

| 맡는 것 | 하는 일 | 파일 |
| --- | --- | --- |
| JSON 흐름 | 아이 모드 **안**에서 화면 넘기기, 알림, 음악 버튼. 바깥 화면은 `open`으로 이름만 부르고 주소는 모름 | `figma/flow.json`, `figma/flow.patch.json`, `screen-player/guide.ts` |
| `Play` | `open`을 받아 props 함수로 밖에 알림. 라우터를 직접 쓰지 않음 | `app/engine.ts`, `app/Play.tsx` |
| 라우터 (`App`) | 주소를 정하고 바깥 화면을 염. 부모 모드는 `Play`를 둔 채 같은 주소 위에 팝업으로 얹고, `/draw`처럼 별도 주소로 떠날 때만 `Play`가 사라지며 three.js 홈과 타이머를 치움 | `src/app/App.tsx` |

기준은 하나임. **Figma 층 그림으로 재생하는 화면과 홈, 이야기 장면은 JSON 흐름, React로 만든 화면은 `App`이 엶.** 부모 모드는 연 아이 화면 위에 팝업으로 띄우므로 아이 화면과 3D 홈 캔버스가 그대로 남아 계속 움직임. 별도 주소로 떠나는 React 화면일 때만 `Play`가 내려가며 3D 캔버스를 치움.

시작 화면과 홈의 자물쇠는 `parentGate`를 통해 매번 보호자 확인을 아이 화면 위 팝업으로 연다. 팝업이 열린 동안 아이 화면은 계속 움직이지만 눌리지 않으며, 닫히면 다시 불러오지 않고 원래 화면으로 바로 돌아간다.

## 예시: 홈의 "같이 만들어요!"에서 React 그림판 열기

아직 없는 코드임. 이름과 주소(`drawing`, `/draw`)는 그림판을 붙이는 PR에서 정함.

1. `figma/flow.patch.json`의 `replace`에서 홈(`685:17038`)의 소파 연결을 바꾸고, `features/home/home.ts`의 `HOME_LOCKED`에서 `같이 만들어요!`를 뺌

   ```json
   "685:17042": [{ "t": { "type": "ON_CLICK" }, "a": [{ "open": "drawing" }] }]
   ```

2. `screen-player/types.ts`와 `screen-player/guide.ts`의 `open` 타입에 `'drawing'`을 더함
3. `app/engine.ts`의 `open`에서 이름을 보고 `onOpenDrawing`을 부르고, `Play`의 props에도 더함
4. `src/app/App.tsx`에서 주소를 이음

   ```tsx
   <Route path="/*" element={<Play onOpenParentGate={…} onOpenDrawing={() => navigate('/draw')} />} />
   <Route path="/draw" element={<DrawingPage onDone={() => navigate('/')} />} />
   ```

**그 PR에서 함께 정할 것**

- 돌아올 때 여는 화면: 별도 주소(`/draw`)로 떠나면 `Play`가 내려가고 `/`로 돌아올 때 로딩부터 시작함. 홈으로 바로 돌아오려면 처음 열 화면을 넘기거나, 부모 모드처럼 팝업으로 띄워 아이 화면을 유지할지 함께 정함
- 넘겨줄 값: 고른 이야기나 그린 그림은 주소에 넣지 않고 `src/stores/`에 둠

## "내가 만들어요!"

홈의 이젤을 누르면 누가 나올까요(SCR-13, SCR-19)가 나오고, 정한 친구(내 친구)를 고르거나 이젤로 주인공을 직접 그릴 수 있음. 이야기는 아직 없어, 내 친구의 "가자!"와 이름까지 붙인 주인공의 "좋아!"는 알림만 띄움.

- 두 화면은 빨간 모자의 주인공 고르기에서 인형과 띠, 연결만 바꿔 만듦(`features/friends/heroPick.ts`). 이젤, 무대, 인형의 크기와 자리는 빨간 모자의 화면을 따라감
- 어느 친구인지와 띠의 이름은 화면을 꾸밀 때 정함(`features/friends/picks.ts`의 `withFriend`). 띠의 글은 그림이 아니라 텍스트임
- 이젤을 고르고 "가자!"를 누르면 도화지가 열림. 도화지, 오리기, "안녕!"은 친구 그리기의 화면을 그대로 쓰고, 돌아가는 곳과 "다 그렸어!"만 바꿈(`features/friends/heroDraw.ts`)
- "다 그렸어!"를 누르면 말로 이름을 붙임(SCR-60 → 60B → 61, `features/friends/heroName.ts`). 말하기 화면과 마이크는 이야기의 것을 함께 씀. 세 화면 모두 뒤로를 누르면 한 번에 "안녕!"(SCR-25)으로 감. 말할 때 화면으로 가면 마이크가 다시 켜져 제자리로 돌아오기 때문임
- 녹음은 `POST /v1/children/{child_id}/speech`로 보내 이름을 알아들음(`features/friends/heroNaming.ts`). 말이 없거나 못 알아들으면 한 번만 다시 묻고, 또 안 되면 그림에 가장 많은 색으로 이름을 지음("초록이야!"). "바꿀래!"로 다시 말하다가 못 붙였으면 색으로 짓지 않고 있던 이름을 그대로 둠. 마이크를 거절했거나, 말한 뒤에 서버가 안 되면 다시 묻지 않고 색 이름을 씀. 색 이름도 새 종이를 쓸 때까지 다시 묻지 않지만, "더 그릴래!"로 더 그려서 가장 많은 색이 바뀌면 이름도 바뀜. 말로 붙인 이름은 바뀌지 않음
- 아이를 고르지 않았거나(로그인과 AI 동의 전) 인터넷이 끊겨 있으면 이름을 묻지 않고 색으로 지어 바로 보여 줌. 이미 지은 이름은 그대로 나옴. 말로 바꿀 수 없어 "바꿀래!"는 숨김
- "바꿀래!"가 있는지는 화면에 들어올 때 정함. 보는 동안 인터넷이 끊기면 버튼은 그대로 있고, 누르면 인터넷 알림을 띄움
- 말을 시작하면 큰 마이크를 누르지 않아도 말하는 중이 되고(아래 "이야기 속 말하기"), 6초 동안 말이 없으면 말하지 않은 것으로 봄
- 말한 뒤 2초 조용하면 "다 했어요!"를 누르지 않아도 넘어감. 이야기의 말하기는 버튼으로만 넘어감. 기다리는 시간은 `heroName.ts`의 `HEARING`에, 말로 세는 소리 크기는 `native/microphone.ts`의 `BASE_HEARING`에 두었고 태블릿에서 다듬음
- 녹음은 앱에도 서버에도 저장하지 않음. 주인공의 이름은 `store.ts`의 `hero`에만 있어 앱을 새로 열면 사라짐
- 뒤로를 누르면 묻지 않고 누가 나올까요로 오고, 그리던 그림이 이젤에 걸려 있음(`features/friends/easelArt.ts`). 다시 열면 이어서 그림. 도화지는 그리기마다 따로 쥐며, 이젤의 것만 어디로 가도 버리지 않음(`features/drawing/board.ts`)
- 그림은 앱이 켜져 있는 동안만 기억함. 앱을 새로 열거나 아이가 바뀌면 사라지고, 서버에는 보내지 않음
- 오려 낸 주인공은 `store.ts`의 `hero`에 그리기 명령으로 남음. 내 친구에는 넣지 않음. 이야기를 이을 때 여기서 꺼내 씀
- 옛날 동화 세 편의 누가 나올까요도 같은 이젤과 도화지, 그림을 씀. 이젤이 있는 화면은 `figma/ids.ts`의 `EASEL_PICKS`에 모아 둠. 이름도 그림과 함께 하나라 어디서 지어도 같이 씀. 어디서 도화지를 열었는지만 기억해, 뒤로와 "좋아!"의 알림이 달라짐

## 그림 화면 붙이는 방법

화면을 바꾸는 코드(`screen-player/switcher.ts`)는 기능을 모름. 기능이 화면에서 할 일은 그 기능 폴더의 담당(`features/<기능>/part.ts`)이 맡고, `app/player.ts`가 담당 목록(`parts`)과 화면을 꾸미는 순서(`dress`)로 엮음. 화면 바꾸는 코드에 기능을 가져오면 lint에서 실패함.

| 때 | 담당이 받는 신호 | 뜻 |
| --- | --- | --- |
| 준비해 | `needs` `group` `images` `waits` `strict` `skips` `trim` `ready` `prepare` `settled` | 받아 둘 그림, 띄워도 되는지, 띄우기 전에 할 일 |
| 나와 | `enter` `shown` `alone` `redraws` `follows` `join` `mount` `attach` `appear` `painted` | 이어 그릴지 새로 띄울지, 어떻게 그리고 나타날지 |
| 눌렸어 | `inert` `hover` `hold` `press` `shuts` `hides` | 손길 |
| 들어가 | `pause` `dispose` | 멈추고 치우기 |

모두 선택이라 필요한 것만 적음. 뜻은 `screen-player/part.ts`의 주석에 있음.

### 예시: 스티커 화면 붙이기

아직 없는 코드임.

1. `features/stickers/part.ts`에 담당을 만듦

   ```ts
   export function createStickersPart(desk: Desk, { stick }: { stick: (name: string) => void }) {
     return {
       // 준비해: 층에 없는 그림을 미리 받음
       images: (_layers, id) => (id === STICKERS ? STICKER_IMAGES : []),
       // 나와: 화면을 그릴 때마다 불림. fresh면 새로 띄운 화면임
       attach(view, id, fresh) {
         if (id === STICKERS && fresh) putStickers(view)
       },
       // 눌렸어
       press(hot) {
         if (desk.id() === STICKERS && hot.n.startsWith('스티커 / ')) stick(hot.n)
       },
     } satisfies ScreenPart
   }
   ```

2. `features/stickers/index.ts`에서 `createStickersPart`를 내보냄
3. `app/player.ts`의 `parts`에 넣음. 화면 자료를 바꿔 담아야 하면 `dress`에 한 줄을 더함

   ```ts
   parts: [createHomePart(…), shelf, tale, board, createFriendsPart(…), createStickersPart(desk, { stick })],
   ```

- 담당은 `parts`의 순서대로 불림. 홈을 치운 뒤에 무대를 준비하고, 책장이 꺼낸 책을 내려놓은 뒤에 이야기가 화면을 읽어야 해서 홈, 책장, 이야기가 앞에 있음.
- 다른 기능의 코드는 가져오지 못함(`eslint.config.js`). 다른 담당의 것이 필요하면 `app/player.ts`가 넘겨줌(도화지의 `drawn`을 이야기와 내 친구에 넘기는 것처럼).
- 화면 바꾸는 쪽에 묻거나 시킬 것은 `desk`로 함: 지금 화면(`id`, `view`), 꾸민 화면(`def`), 다른 화면으로 가기(`go`), 기다린 뒤에도 그 화면인지(`live`).

## 내 친구의 친구 수

처음에는 누구에게나 예시 친구 2명(콩이, 퐁이)이 보임(`features/friends/picks.ts`의 `FRIENDS`). 개발 중에는 주소 뒤에 `?friends=1`처럼 붙여 1~3명을 볼 수 있음.

액자는 친구 수만큼만 걸고, 먼저 만든 친구부터 왼쪽에서 차례로 세움. "친구 그릴래!"는 늘 맨 오른쪽임(셋이 다 차면 왼쪽 아래 버튼). Figma는 아직 예전 순서라 `features/friends/picks.ts`의 `lineUp`이 자료를 읽을 때 자리를 옮김.

정한 친구는 액자 자리가 아니라 친구의 고유 번호로, 아이마다 따로 기억함(`stores/session.ts`의 `friendPicks`). 정한 친구가 액자에서 빠지면 맨 왼쪽 친구가 대신 나옴(`features/friends/picks.ts`의 `homeFriend`). 새로 고치면 모두 지워짐.

직접 그린 친구는 `mine~<그림 번호>`라는 고유 번호를 갖고, 지금 액자에 걸린 친구들과 그린 그림(그리기 명령)은 아이마다 `stores/session.ts`의 `friendLists`에 남음. 로그아웃하거나 아이를 지우거나 새로 고치면 사라짐. 액자, 홈, 대화창의 그림은 그때그때 명령에서 오려 만듦(`features/friends/art.ts`, 자리는 `features/friends/draw.ts`의 `DRAWN_SPOTS`). 이름은 이젤의 주인공과 같은 규칙으로 말해서 짓고(`features/friends/heroName.ts`), 못 지으면 그림에 가장 많은 색으로 "초록이"처럼 지음(`features/friends/art.ts`의 `mostOf`). 액자에 걸기 전에는 `NEW_NAME`에, 건 뒤에는 자리마다 `NAME_AT`에 두어 이름표와 대화창에 씀. 다른 친구를 그리러 오면 새로 지음.

개발 중에 주소 뒤에 `?dev=1`을 붙이면 친구 수(1~3명)를 바꾸는 버튼이 위에 나옴(`app/DevBar.tsx`). 배포한 앱에는 들어가지 않음.

친구의 말은 무작위임(`features/friends/talk.ts`). 들어올 때 골라져 있던 친구는 인사나 자랑을 하고, 다른 친구를 고르면 "좋아!"로 대답할 수 있는 말로 물음. 말을 더하려면 `HELLOS`나 `ASKS`에 한 줄을 더하면 됨.

친구의 대화창과 말풍선은 종이(`say-bubble*`, `say-friend*`)만 그림이고 이름과 말은 텍스트임. 층의 `say`에 적으면 `screen-player/say.ts`가 씀. Figma에는 글자까지 그려진 그림으로 있어, 자료를 읽을 때 종이로 바꾸고(`features/friends/picks.ts`의 `onPaper`) 층의 `txt`를 정한 친구의 말로 씀(`withFriend`). 말은 `txt`에 `작은 마을에 / 거북이가 살았어요!`처럼 적고, 둘째 조각이 노란 테이프로 강조됨. 친구 바꾸기의 안내 띠(`say-strip*`)도 텍스트임. 책 읽기의 말풍선(엄마), 다른 화면의 안내 띠, 버튼은 아직 글자까지 그려진 그림임.

## 이야기 장면(`stages/story`)

이야기의 사건(SCR-47), 질문(SCR-46), 구름(SCR-06A·B·C), 장면 꾸미기(SCR-07A)는 배경·주인공·구름만 `stages/story`가 그리고, 버튼과 글은 지금처럼 층으로 얹음. 앞뒤 장면이 같은 그림에서 끊기지 않게 이어져야 해서 라우터로 옮기지 않고 `Play` 안의 층 뒤에 무대를 깖.

| 하는 일 | 파일 |
| --- | --- |
| 장면의 그림과 움직임 | `src/stages/story/scenes/brokenBridge.ts`(사건, 질문), 같은 폴더의 `river.ts`(장면 꾸미기) |
| 구름 놀이. 뒤에 무엇이 있는지 모르므로 다른 장면도 덮을 수 있음 | `src/features/minigames/clouds` |
| 무대를 언제 준비하고, 멈추고, 치울지 | `features/story/stageControl.ts` |
| 무대가 그리는 층을 빼고 나머지를 그림 | `features/story/part.ts`의 `trim` |

- 첫 장면(SCR-45)의 책이 다 펼쳐지면 홈의 3D 캔버스를 먼저 치운 뒤 이야기 무대를 멈춘 채 준비함. 나가기 확인이 열리면 홈을 뒤에서 여러 프레임에 나눠 다시 짓고(멈춤 커튼에서는 짓지 않음), 이야기로 돌아가면 다시 치움. 사건으로 넘어갈 때 첫 장면의 그림만 걷어 내고 질문도 같은 무대를 이어 씀.
- 구름 화면은 `features/story/cloudScreens.ts`가 동화 세 편마다 네 장(`<질문 id>-cloud`, `-last`, `-open`, `-play`)씩 만듦. 네 장이 구름으로 덮은 `river.ts`의 한 장면을 이어 쓰고, 손길(`screen-player/input.ts`의 `bindRub`, `features/story/part.ts`의 `rub`)이 장면의 모습을 바꿈. 구름이 없는 곳만 만져도 가까운 구름이 하나씩 걷혀 막히지 않음.
- 다른 무대에서 구름으로 갈 때는 준비하는 동안 지금 장면을 같은 모습의 그림으로 가려 둠(`features/story/part.ts`의 `cover`).
- 구름의 12초는 그림이 준비되는 시간을 흉내 낸 값임. 서버가 그림을 만들면 `features/story/cloudScreens.ts`의 `WAIT.cloud` 대신 준비됐다는 소식으로 바꾸면 됨. 도와주러 온 친구는 아래 "아이가 그린 친구"를 따름.
- 강(`-play`)은 화면보다 816px 더 넓고, 주인공이나 새 친구를 만질 때마다 나아감. 만지지 않아도 물살을 따라 약 15초면 건너편에 닿음. 닿으면 주인공이 뭍에 내리고 `onLand`가 책으로 넘김(`app/engine.ts`). 그동안 길잡이는 시간을 세지 않음(`screen-player/guide.ts`의 `leads`). 무대를 열지 못했을 때만 좁은 강의 그림으로 8초 뒤에 넘어감. 빠르기는 `river.ts`의 `PUSH`, `DRIFT`에서 바꿈.
- 나가기 확인이 떠 있는 동안에는 무대가 멈춤. 태블릿을 세워 들거나 앱을 나가 있는 동안에는 첫 장면부터 질문까지 저절로 넘어가는 시간과 글도 함께 멈추고, 돌아오면 남은 만큼 이어 감(`app/Play.tsx`의 `away`). 이야기를 떠나면 새 화면이 다 덮은 뒤에 치움.
- WebGL을 못 쓰거나, 그림을 못 불러오거나, 9초 안에 준비되지 않으면 `screens.json`의 Figma 그림으로 보여 줌. 그때 다음 화면은 길잡이의 타이머가 넘기므로 갇히지 않음.
- 말하기(SCR-05)도 질문의 무대를 그대로 이어 씀.
- 장면을 더할 때는 Figma 자료를 `screens.json`에 넣고, `features/story/stageControl.ts`에서 어느 배경을 어느 장면으로 바꿀지 정하면 됨.

## 서버와 만드는 이야기

아이를 고른 상태에서 옛날 동화의 주인공을 고르면 서버에 이야기를 만들고, 답할 때마다 서버가 만든 다음 장면을 보여 줌. 아이를 고르지 않았으면 전처럼 정해진 이야기가 나옴.

| 하는 일 | 파일 |
| --- | --- |
| 서버 요청 네 개와 응답 검사 | `src/api/storyClient.ts` |
| 답 보내기, 장면을 1초마다 물어보기, 다음 화면 정하기 | `features/story/liveStory.ts` |
| 마을에서 묻는 화면(`<질문 id>-ask`)과 들려주는 화면(`-tell`), 서버의 글과 진행 별 | `features/story/live.ts` |
| 장면마다 종이 무대를 고르고 세우기 | `features/story/popup.ts`, 조각의 자리는 `popupStages.ts` |
| 무대에 서는 인물, 주인공의 모습, 아이 그림의 자리 | `features/story/cast.ts` |
| 빈 종이 그림 위에 글자 쓰기 | `screen-player/say.ts` |

- 강을 건너는 질문(`prefab_key`가 `river`)만 강가에서 묻고 배로 건넘. 나머지는 서버가 준 배경 이름(`prefab_key`)의 종이 무대에서, 그 이름의 무대가 없으면 첫 장면의 마을에서 보여 줌. 구름 놀이의 배경은 모두 강이지만, 강을 건너는 장면이 아니면 구름이 걷히자마자 그 장면의 무대로 감.
- 서버의 `background.turns`에 적힌 줄부터 배경과 인물이 바뀜. 무대가 바뀌면 새로 나온 조각만 뒤에서 앞으로 일어서고, 같은 무대면 그대로 서 있음.
- 서버의 `cast`에 적은 이름이 `cast.ts`에 있어야 나옴. 비어 있으면 주인공과 아이의 그림만 나옴. 인물을 더할 때는 `cast.ts`에 자리를 적고 server의 `data/stories/*.toml`에 이름을 적음.
- 장면이 아직이면 지금 화면에 머물며 알림을 띄우고, 준비되면 저절로 넘어감. 인터넷이 끊기면 3초마다 다시 해 봄.
- 서버 이야기에서 말로 답하면 `/speech`가 돌려준 낱말을 확인한 뒤 `/answer`에 보냄. 그림이 있으면 함께 보냄. 말로 답한 것은 서버가 그려 줌(위 "아이가 그린 친구").
- 완성 책은 첫 장과 둘째 장의 글만 서버의 글이고 그림은 전과 같음.

## 이야기 속 그리기(`drawing-engine`)

질문(SCR-46)의 "그릴래!"를 누르면 나오는 그리기(SCR-36, 04, 68, 37)는 Figma 층을 그대로 쓰되, 정말로 그릴 수 있게 자료를 읽을 때 층과 연결을 바꿈.

| 하는 일 | 파일 |
| --- | --- |
| 도구·색 조각, 누를 곳, 뒤로 확인(SCR-68C), 동화별 쪽지 | `features/drawing/screens.ts` |
| 그림 한 장을 쥐고, 도구를 받고, 그림에 맞는 화면으로 옮김 | `features/drawing/board.ts` |
| "다 했어요!"를 언제 보여 줄지 | `features/drawing/recognize.ts` |
| 도구의 모습 | `features/drawing/tools.ts`, `toolArt.ts` |

- 화면은 그림을 따라감: 첫 획을 그으면 그린 화면, 다 되돌리면 그리기 전, 새 종이로 지우면 지운 직후. 배경이 같아 층을 이어 쓰므로 긋는 도중에 바뀌어도 선이 끊기지 않음.
- 그림은 그리기 화면, 두 확인 화면, 말하기에 다녀오는 동안 쥐고 있고, 다른 화면으로 가면 버림. "다 했어요!"를 누르면 고른 동화의 구름으로 가고(`features/story/cloudScreens.ts`의 `linkClouds`), 그 직전에 이야기와 책에 넘겨줌(아래 "아이가 그린 친구").
- 그리다가 "말할래!"를 누르면 고른 동화의 말하기로 가고, 뒤로를 누르면 그리던 화면으로 돌아옴(`features/story/drawTalk.ts`의 `linkTalks`).
- "다 했어요!"는 그림을 알아볼 수 있을 때만 보임. AI가 붙기 전이라 지금은 그린 양으로 판단함. AI를 붙일 때는 `Recognizer` 하나를 만들어 `createJudge`에 넘기면 됨.

## 친구 그리기와 오리기

내 친구의 "친구 그릴래!"로 갈 화면임(SCR-22 → 23 → 24 → 25 → 60 → 60B → 61). "다 그렸어!"를 누르면 이름을 말하고, 이름이 붙은 뒤 "좋아!"를 누르면 빈 액자에 들어가 바로 정한 친구가 됨. 친구가 셋이면 벽의 액자를 눌러 새 친구의 액자와 바꾸고(SCR-66E, F, `features/friends/swap.ts`, 움직임은 `features/friends/swapFrames.ts`), "좋아!"를 누르면 벽의 액자가 그대로 커지며 내 친구로 이어지고 새 친구가 폴짝 뜀. 고르기 전에 뒤로나 "그대로 둘래!"를 누르면 그대로 둘지 물음(SCR-66G). 개발 중에는 `/SCR-22`로 바로 열 수 있음.

| 하는 일 | 파일 |
|---|---|
| 화면과 연결. 도화지, 도구, 새 종이와 뒤로 확인은 이야기 속 그리기의 것을 함께 씀 | `features/friends/draw.ts`, `features/drawing/screens.ts`의 `FRIEND_DRAW` |
| 그림을 오려 친구로 만들고, 그림과 색이 구별되는 크레파스 종이를 고름 | `features/friends/art.ts` |
| 오린 종이의 바깥 선을 뽑아 가위의 길로 바꿈 | `features/drawing/outline.ts` |
| 가위가 오리는 움직임과 "안녕!"의 빛줄기, 색종이 조각 | `features/friends/cut.ts` |

- 떨어진 조각은 크림색 종이 띠로 이어 한 장으로 오림(`features/drawing/cutout.ts`의 `join`). 도화지 끝까지 찬 그림은 종이 가장자리를 따라 오림.
- 오리는 화면은 약 4.5초 뒤 스스로 넘어가고, 화면을 누르면 빨라짐. Figma의 세 장(SCR-24A~C)을 한 화면으로 이어 그림.
- "더 그릴래!"로 돌아가면 그리던 도화지가 그대로 있고, 한 획이라도 바뀌었을 때만 다시 오림.

## 아이가 그린 친구

도화지에 그린 것이 남아 있으면, 말로 답했어도 그 그림이 주인공과 나란히 배를 타고 강을 건너고 완성 책의 표지, 뒤 카드, 책 속 장에 나옴. 빈 도화지로 말만 했으면 서버가 그린 그림이 그 자리에 나오고, 책의 "우리가 그렸어요" 장은 건너뜀. 서버 그림은 구름을 걷는 동안 받아 두었다가 다음 장면에서 바꿈. 아직 못 그렸으면 친구 없이 가고 다음 장면에서 다시 받음. 고래라고 말했거나 서버 없이 볼 때는 앱에 든 고래가 나옴(내 친구가 퐁이면 분홍 고래).

| 하는 일 | 파일 |
| --- | --- |
| 그림을 자르고 크림색 테두리와 그림자를 붙임. 이야기를 모르므로 다른 화면에서도 쓸 수 있음 | `features/drawing/cutout.ts` |
| 구름으로 처음 들어갈 때 그림을 넘겨받고, 책 그림 위에 얹음 | `features/story/guestArt.ts` |
| 배와 고래, 그림이 놓이는 자리, 그림이 있을 때와 없을 때 누를 곳 | `features/story/guest.ts` |

- 선과 색은 고치지 않음. 화면의 캔버스를 복사하지 않고 그린 명령을 큰 크기로 다시 그리므로 흐려지지 않음.
- 그림을 다른 곳에 세울 때는 `cutOut(doc.commands)`로 오린 뒤 `fitIn(오린 그림, 자리)`이 돌려주는 자리에 `image`를 놓으면 됨. 테두리 없이 그린 그대로가 필요하면 `cutOut(doc.commands, 0)`을 씀. 빈 도화지면 `null`임.
- 그림 이름 뒤의 `~<번호>`는 파일 위에 아이 그림을 얹는다는 뜻이고, 번호는 그림마다 다름. 얹지 못하면 배만 있는 그림이 나옴.
- 저장 기능이 없어 새 이야기를 시작하거나 새로고침하면 그림이 없어짐.

## 이야기 속 말하기

질문의 "말할래!"를 누르면 내 차례(SCR-05A)가 나오며 마이크가 저절로 켜지고, 말을 시작하거나 큰 마이크를 누르면 말하는 중(SCR-05B)이 됨. Figma에는 공룡 이야기의 그림 한 벌뿐이라, `features/story/talk.ts`가 장면마다 그 장면의 배경과 주인공 위에 얹은 화면을 만듦(`<장면 id>-turn`, `<장면 id>-talking`). "말할래!"의 연결이 SCR-05A를 가리키는 화면이면 어디든 붙고, 뒤로를 누르면 들어온 화면으로 돌아감.

진짜 마이크는 `native/microphone.ts`가 맡고, 막대와 스프링 계산은 `features/story/micBars.ts`에 있음. 이름 말하기도 같은 마이크를 씀. 말하기를 떠나거나 앱을 나가고 화면을 세워 둘 때(`hold`), 또는 엔진을 치울 때 바로 끔. 앱에 돌아오거나, 말하다가 꺼져(녹음이 30초를 채웠을 때도) 내 차례로 돌아오면 저절로 다시 켬. 내 차례에서 기다리는 중에 기기가 마이크를 가져가면 큰 마이크를 누르거나 나갔다 와야 켜짐. 권한을 거절하거나 마이크를 쓸 수 없으면(기다리는 중에 녹음기가 다시 켜지지 않을 때도) 알림을 띄우고 그리기 화면으로 보냄(그리다가 왔으면 그리던 그림과 화면을 유지함). 브라우저는 `https`나 `localhost`에서만 마이크를 열어 줌. 서버 질문에서는 MediaRecorder로 최대 30초까지 녹음함(서버가 30초를 넘으면 받지 않음). “다 했어요!”로 녹음을 마치면 기존 알림에 서버 확인 문장이나 낱말이 나오고, 다시 “다 했어요!”를 눌러야 제출함. 확인 음성 URL이 없으면 기기에서 한국어로 읽음. 뒤로를 누르면 내 차례에서 다시 말할 수 있음. 인식 결과가 retry이면 같은 장면의 다음 녹음을 again=true로 보냄. 그림판에서 왔으면 확인 후 그리던 화면으로 돌아가며, 그림을 마칠 때 확인한 낱말도 함께 보냄.

말을 시작했는지는 `native/microphone.ts`의 `hark`가 소리 크기로 알아챔. 기준은 같은 파일의 `BASE_HEARING`과 `features/friends/heroName.ts`의 `HEARING`임(이만큼 큰 소리가 0.2초 이어지면 말임).

- 마이크가 켜지고 0.5초까지와, 앱이 말하는 동안("다른 말로 해볼래요")의 소리로는 시작하지 않음
- 기다리는 동안 1초마다 새로 녹음해 앞의 것을 버리고, 말을 시작하면 그 앞의 1~2초부터 남김. 첫소리가 잘리지 않고, 오래 기다려도 30초가 차지 않음. 녹음기를 겹쳐 켜지 못하는 기기에서는 하나씩 켬
- 소리 크기만 보므로 옆 사람의 말에도 시작될 수 있음. 태블릿에서 듣고 기준을 맞춰야 함

Figma 유저 플로우 `937:61064`(SCR-49)는 두 그림 후보를 고르는 화면임. 현재 SpeechResult에는 후보 그림과 두 번째 낱말이 없어 단일 낱말 확인에는 SCR-05B의 기존 조작을 유지함. 단일 낱말 전용 시안은 별도 확인 필요.

## 홈을 그림으로 보여 주는 때

로딩 막대는 나머지 그림보다 먼저 나와 준비를 기다림. 마을 그림, 홈, 시작 화면의 그림이 모두 준비돼야 끝까지 차고 시작 버튼이 나옴(`features/home/part.ts`의 `waits`, `features/home/loading.ts`).

WebGL을 못 쓰거나, 조각 그림을 못 불러오거나, 9초(`features/home/home.ts`의 `PREPARE_TIMEOUT`) 안에 준비되지 않으면 three.js 대신 Figma 그림으로 된 홈을 보여 줌.

## 고른 아이 기억하기

고른 아이의 ID만 기기에 남기고(`stores/session.ts`의 `savedChildId`), 앱을 다시 켜면 서버에서 동의와 아이 목록을 확인한 뒤 그 아이로 이어 감(`app/useSavedChild.ts`). 아이가 하나뿐이면 그 아이를 고름. 로딩, 시작, 홈 화면에서만 하고, 늦게 찾아도 보던 화면은 그대로 둠. 로그아웃하면 ID를 지움.

## 내 책의 책 수

아이를 고른 상태면 `features/shelf/useBooks.ts`가 서버에서 그 아이의 완성 동화를 받아 `engine.setBooks`로 넘기고, 부모 팝업이 닫힐 때, 홈을 드나들 때, 인터넷이 다시 연결될 때 다시 읽음. 아이를 고르지 않았을 때만 `features/shelf/books.ts`의 예시 책 12권이 보임.

개발 중에는 아이를 고르지 않은 상태에서 주소 뒤에 `?books=0`처럼 붙여 다른 권수를 볼 수 있음. 0권이면 홈의 책장이 빈 책장(SCR-17)으로 감.

## 책장에서 책 꺼내기

예시 책 가운데 속 장이 있는 네 권(`features/shelf/books.ts`의 `insideOf`)을 누르면 책이 가운데로 나와 제목을 보여 주고(SCR-48A~C, `features/shelf/shelf.ts`), 한 번 더 누르면 바로, 누르지 않으면 3초 뒤 그 자리에서 펼쳐져 완성 책의 첫 장이 됨(SCR-48D·E, `features/shelf/pageTurn.ts`의 `openPulled`). 꺼낸 책은 이미 완성한 책이라 지금 그린 그림을 얹지 않고, 끝까지 넘기면 책장에 꽂기를 거치지 않고 밀어 둔 자리 그대로 책장으로 돌아옴(`guest`가 `pulled`인 연결). 나머지 예시 책은 속 장이 없어 알림만 띄움.

서버의 책은 누르면 속 장을 받은 뒤에 꺼냄(`features/shelf/savedBook.ts`). 장면 하나가 한 장이고, 셋째 장부터는 둘째 장 화면에 글과 그림만 바꿔 담음(`features/shelf/bookScreens.ts`의 `withLeaf`). 그림은 강 장면이면 강, 아니면 마을이고 자유 동화는 공룡 그림을 씀. 쪽 표시 그림은 세 쪽까지만 있어 뺌.

## 완성 책의 동화

책의 표지, 그림, 글은 고른 동화로 바뀜(`features/shelf/bookScreens.ts`의 `withTale`). 화면은 한 벌이고 펼친 책의 그림은 이름 뒤에 `-hood`, `-pig`, `-turtle`이 붙음. 표지는 책장과 같은 책 틀에 마지막 장면을 담음(`screen-player/cover.ts`, `features/story/bookPicture.ts`). 개발 중에는 `/SCR-08A?tale=1`처럼 붙여 빨간 모자(1), 막내 돼지(2), 거북이(3)의 책을 볼 수 있음.

도와준 새 친구는 아이가 그린 그림이고, 없으면 고래임("아이가 그린 친구").
