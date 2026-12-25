# 자녀 모드 화면 에셋

이 폴더의 그림은 **동꾸북 프로젝트 디자인에서 내보낸 화면 조각**이며, 실제 아이의 그림이 아닙니다.

## 출처

동꾸북 디자인 Figma의 `Page 7`에서 2026-12-25에 2배 크기 WebP로 내보냈습니다.

| 폴더 | 내용 | 개수 | 쓰는 곳 |
| --- | --- | --- | --- |
| `layers/` | 로딩(SCR-11A), 시작(SCR-11B), 책 펼쳐짐, 홈(SCR-01) 화면의 층 그림 | 32 | `src/features/kid/data/screens.json`이 파일 이름으로 가리킴 |
| `home/` | 팝업북 홈의 조각(벽, 지붕, 가구, 이름표, 자물쇠 등) | 33 | `src/features/kid/home/pieces.json`과 `homeStage.ts` |

- `layers/`의 파일 이름(`p` + 글자 10개)은 내보낼 때 그림 내용으로 자동으로 붙인 것입니다. 같은 그림은 여러 화면이 한 파일을 함께 씁니다.
- 그림 내용은 다시 그리거나 보정하지 않았습니다.
- 화면이 늘어나면 그 화면이 쓰는 그림만 더합니다.

## 좌표와 순서

화면별 층의 자리와 순서는 `src/features/kid/data/screens.json`, 홈 조각의 자리는 `src/features/kid/home/pieces.json`에 있습니다.
