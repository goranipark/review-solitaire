# 복습 솔리테어

트라이픽스(TriPeaks) 솔리테어에 교과 개념을 입힌 복습용 웹 게임입니다.
같은 무늬(단원) 카드를 개념 순서대로 이으면 보너스 점수와 함께 두 개념이 어떻게 이어지는지 설명이 나옵니다.
판이 끝나면 결과 화면에서 이번 판에 연결한 개념과 단원별 "개념 길"을 볼 수 있어 수업 마무리에 쓰기 좋습니다.

- 지금 들어 있는 세트: **과학 4-2** (초등 4학년 2학기, 2022 개정 교육과정)
- 로그인·광고·외부 전송 없음. 최고 점수만 기기(브라우저)에 저장합니다.

## 바로 하기

- 온라인: <https://goranipark.github.io/review-solitaire/>
- 내려받아 하기: 이 페이지의 **Code → Download ZIP**으로 내려받아 압축을 풀고 `index.html`을 더블클릭하면 바로 실행됩니다. 인터넷 연결이 필요 없습니다.
- 권장 화면: 터치 크롬북 가로(1366×768). 큰 모니터와 휴대폰에서도 됩니다(휴대폰은 가로가 편합니다).

## 놀이 방법

게임을 열면 시작 화면이 나옵니다. [시작하기]를 누르면 바로 판이 시작되고, [놀이 방법]으로 규칙을 먼저 볼 수 있습니다.

1. 바닥 카드보다 숫자가 1 크거나 1 작은 카드를 누르면 바닥으로 갑니다. 무늬는 달라도 됩니다.
2. 8과 1도 이어집니다.
3. 낼 카드가 없으면 뽑기 더미를 누릅니다. 이때 콤보가 끊깁니다.
4. 같은 무늬 카드를 순서대로 내면 **개념 연결**: +30점과 함께 화면 가운데에 두 개념이 어떻게 이어지는지 설명 창이 뜹니다. [확인했어요]를 눌러야 닫힙니다.
5. 카드를 길게 누르면(마우스는 올리면) 개념 설명을 볼 수 있습니다.
6. 와일드 2번, 되돌리기 1번을 쓸 수 있습니다. 배치판 28장을 모두 치우면 클리어입니다.
7. 배치판 모양은 새 게임마다 바뀝니다 (봉우리 셋, 큰 산, 쌍둥이 산, 골짜기, 다이아몬드, 계단).

## 파일 구성

```
index.html, style.css, game.js   게임 (건드리지 않아도 됨)
cards.js                         카드 세트 (이 파일만 바꾸면 다른 세트)
assets/cards/                    카드 그림 (spade-1.webp … heart-8.webp)
assets/card-back.webp            카드 뒷면
assets/background.webp           배경
assets/fonts/                    글꼴 (선플라워·고운돋움, 쓰는 글자만 남긴 WOFF2) + OFL.txt
```

그림 파일이 없어도 게임은 완전히 동작합니다. 그림이 없는 카드는 단원 색 배경과 큰 무늬 기호로 대신 그립니다.

## 나만의 세트 만들기

`cards.js`를 복사해서 내용만 바꾸면 다른 학년·과목 세트가 됩니다. 어떤 과목이든 아래 틀만 지키면 됩니다.

### 틀: 단원 4개 × 개념 8개

- **무늬 4개 = 단원 4개**입니다. 단원이 더 많으면 4묶음으로 합치고, 적으면 큰 단원을 나눕니다.
- **숫자 1~8 = 단원 안의 개념 순서**입니다. 이웃한 숫자끼리는 실제로 이어지는 개념(순서, 원인→결과, 짝 개념)이어야 합니다.
- **8 다음은 다시 1**로 이어집니다. 8에서 1로 돌아가는 연결도 말이 되게 고릅니다.
- 한 판에는 64장(32장 × 2벌) 중 52장이 무작위로 나옵니다. 그래서 개념은 꼭 32개(4 × 8)여야 합니다.

### meta (세트 정보)

```js
meta: {
  id: "sci-4-2",        // 세트 고유값. 최고 점수 저장 이름에 쓰이므로 공개 후에는 바꾸지 마세요
  set: "과학 4-2",       // 화면 제목에 "복습 솔리테어 · 과학 4-2"로 나옴
  grade: "초등 4학년 2학기",
  curriculum: "2022 개정 교육과정",
  ranks: 8,             // 바꾸지 마세요
  copies: 2             // 바꾸지 마세요
}
```

### suits (단원 4개)

| 항목 | 뜻 | 예 |
|---|---|---|
| `id` | 무늬 이름 (spade, club, diamond, heart 그대로) | `"spade"` |
| `symbol` | 무늬 기호 | `"♠"` |
| `unit` | 단원 전체 이름 (말풍선에 표시) | `"1. 밤하늘 관찰"` |
| `short` | 짧은 이름 (결과 화면에 표시) | `"밤하늘"` |
| `color` | 단원 색 | `"#2E3A78"` |

### cards (개념 32개)

| 항목 | 뜻 | 쓰는 요령 |
|---|---|---|
| `id` | `무늬-숫자` | `"spade-3"`. 그림 파일 이름과 같아야 함 |
| `name` | 개념 이름 (카드 아래 표시) | 8글자 안팎. 길면 두 줄로 줄바꿈 |
| `desc` | 개념 설명 (길게 누르면 나옴) | 한두 문장, 해요체 |
| `next` | 다음 숫자 개념으로 이어지는 설명 | 이 카드에서 다음 카드로 "왜 이어지는지". 8의 `next`는 1로 이어지는 설명 |
| `image` | 그림 경로 | `"assets/cards/spade-3.webp"` |

개념 연결 설명은 항상 **앞 개념의 `next`**를 보여 줍니다. 예를 들어 상현달(3) 위에 초승달(2)을 내도 화면에는 `초승달 → 상현달`과 초승달의 `next`가 나옵니다.

## 카드 그림 규격

| 파일 | 크기 | 형식 |
|---|---|---|
| `assets/cards/{id}.webp` (32장) | 512 × 512 | WebP |
| `assets/card-back.webp` | 500 × 700 | WebP |
| `assets/background.webp` | 1920 × 1080 (약 150KB) | WebP |

- 그림 안에 글자·숫자를 넣지 않습니다. 개념 이름과 숫자는 게임이 따로 표시합니다.
- 배경은 크림색(`#FFF8EC`)으로 하면 카드와 자연스럽게 이어집니다.

### 화풍을 맞추는 공통 스타일 (모든 그림 프롬프트 뒤에 붙이기)

```
Cute storybook illustration for a children's educational card game.
Soft gouache and watercolor texture, rounded friendly shapes, gentle outlines,
warm pastel palette with a {SUIT_COLOR} accent.
One clear centered subject, simple composition readable at small size.
Plain cream background (#FFF8EC), no frame, no border.
Absolutely no text, no letters, no numbers, no labels.
Square 1:1.
```

`{SUIT_COLOR}`에는 단원 색을 영어로 적습니다 (예: `deep navy blue`, `fresh leaf green`, `sky blue`, `warm coral red`).
기준 카드 1장을 먼저 만들고, 나머지는 그 그림을 첨부해 "이 그림과 같은 화풍으로"라고 요청하면 화풍이 잘 맞습니다.

## 라이선스

- 코드: MIT
- 카드 문구와 그림: CC BY-NC 4.0 (출처 표시, 비영리)
- 글꼴: 선플라워(Sunflower), 고운돋움(Gowun Dodum) — SIL Open Font License 1.1 ([assets/fonts/OFL.txt](assets/fonts/OFL.txt))

자세한 내용은 [LICENSE](LICENSE)를 보세요.

제작: 고라니선생 · 카드 그림: AI(Gemini) 생성
