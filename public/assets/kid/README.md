# 자녀 모드 화면 에셋

이 폴더의 그림은 **동꾸북 프로젝트 디자인에서 내보낸 화면 조각**이며, 실제 아이의 그림이 아닙니다.

## 출처

동꾸북 디자인 Figma의 `Page 7`에서 2026-12-25에 2배 크기 WebP로 내보냈습니다.

| 폴더 | 내용 | 개수 | 쓰는 곳 |
| --- | --- | --- | --- |
| `layers/` | 로딩(SCR-11A), 시작(SCR-11B), 책 펼쳐짐, 홈(SCR-01), 이야기, 이야기 속 그리기, 내 책장 화면의 층 그림 | 371 | `src/features/kid/data/screens.json`이 파일 이름으로 가리킴 |
| `home/` | 팝업북 홈의 조각(벽, 지붕, 가구, 이름표, 자물쇠 등) | 43 | `src/stages/home/pieces.json`과 `homeStage.ts` |

- `layers/`의 파일 이름(`p` + 글자 10개)은 내보낼 때 그림 내용으로 자동으로 붙인 것입니다. 같은 그림은 여러 화면이 한 파일을 함께 씁니다.
- `story-*`는 책이 열리는 장면과 이야기 첫 장면의 조각입니다. 마을의 소품을 하나씩 일으키려고 한 장이던 그림을 나누어 뽑았고, `src/features/kid/layers/screens/village.ts`와 `storyOpen.ts`가 이름으로 가리킵니다.
- 이야기의 사건에서 다리가 무너지는 그림 여섯 장은 위의 마을 조각과 Figma의 사건 배경(`p8c63801ab7`)을 자르고 이은 것입니다. `story-crossing`은 마을에서 다리를 빼고 빈 곳을 메운 것, `story-bridge-1`~`4`는 떼어 낸 다리를 네 조각으로 나눈 것, `story-broken`은 사건 배경에서 무너진 강만 오린 것입니다. `src/stages/story/scenes/brokenBridge.ts`가 씁니다.
- 로딩 막대 두 장(`xbar0`, `xbar100n`)은 Figma에서 내보낸 그림을 고친 것입니다. 글자를 "조금만 기다려요!"로 바꿔 막대 아래로 옮겼고, 별은 지우고 `xstar`를 따로 움직입니다. 글자는 `xbar0`에만 있습니다.
- 부모 모드로 들어가는 자물쇠(`parent-lock`)는 뒤로, 음악 버튼과 같은 모양으로 새로 그린 것입니다. 홈과 시작 화면이 함께 씁니다. 시작 화면에서 그 아래에 붙는 "보호자 확인" 팻말(`parent-lock-label`)도 같은 모양으로 새로 그렸습니다.
- 완성 책의 넘기는 귀퉁이 두 장(`corner-next`, `corner-prev`)은 홈의 소품과 같은 재료감(종이 결, 바느질, 두께)으로 새로 그린 것입니다. 크기와 자리는 Figma와 같습니다.
- 주인공 고르기의 이젤(`xeasel`)은 Figma에서 내보낸 그림에서 종이 위의 동그라미 화살표만 지운 것입니다. 나머지 그림은 다시 그리거나 보정하지 않았습니다.
- `home/shelf-<0·3·6·9·12>`는 책 수에 따라 바꿔 쓰는 책장입니다. 그림자와 옆면은 three.js가 그리므로 정면 그림에는 넣지 않습니다. `layers/shelf-flat-*`는 그림으로 된 홈의 책장이라 그림자까지 그려져 있습니다. 숫자는 코드가 쓰므로 `home/badge`는 빈 동그라미입니다.
- `layers/shelf-cover-*`는 책장에 꽂힌 예시 책의 표지, `shelf-hint-*`는 옆으로 밀기 안내입니다.
- 주인공 고르기의 무대 세 장(`xstage`, `xstage-doll`, `xstage-easel`)은 Figma 무대에서 커튼과 윗장식만 인형과 같은 종이 결의 그림으로 바꾼 것입니다. 커튼은 끈 쪽으로 모이게 접혀 있습니다.
- 이젤을 고른 화면의 무대(`xstage-easel`)와 안내 띠(`xband-easel`)는 Figma에 없어 새로 만들었습니다. 무대는 Figma 무대의 조명을 이젤 쪽으로 옮긴 것이고, 안내 띠는 Figma 띠에서 글자를 바꾸고 폭을 줄인 것입니다.
- `-whale`, `-turtle`이 붙은 그림은 내 친구에서 퐁이, 토토를 정했을 때 쓰는 것으로, Figma에 없어 새로 만들었습니다. 대화창 그림은 Figma 대화창에서 콩이와 이름표의 글자만 바꾼 것이고, `src/features/kid/data/friendPicks.ts`가 가리킵니다.
- `draw-*`는 이야기 속 그리기의 그림입니다. 도화지의 쪽지 세 장(`draw-note-*`)은 Figma의 공룡 장면 쪽지를 동화마다 주인공이 무너진 다리 앞에 선 장면으로 바꾼 것이고, 뒤로 확인(`draw-leave`, `draw-leave-ask`)은 새 종이 확인의 버튼과 대화창에서 글자와 그림만 바꾼 것입니다. `draw-undo-lines`는 되돌리기 둘레의 선 열다섯 조각을 한 장으로 합친 것입니다. 도구와 색은 고른 색으로 물들어야 해서 그림이 아니라 `src/features/kid/layers/screens/drawArt.ts`의 SVG로 그립니다.
- 화면이 늘어나면 그 화면이 쓰는 그림만 더합니다.

## 좌표와 순서

화면별 층의 자리와 순서는 `src/features/kid/data/screens.json`, 홈 조각의 자리는 `src/stages/home/pieces.json`에 있습니다.
