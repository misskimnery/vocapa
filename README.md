# 단어 시험지

단어장을 올리면 시험지를 만들어 A4로 인쇄하는 과외용 웹앱입니다. 지금은 1단계(단어장 등록과 시험지 인쇄)까지 들어 있습니다.

## 할 수 있는 일

- 단어장 등록: 사진, PDF, 엑셀(.xlsx), CSV, 직접 입력. 확인하고 확정한 단어장만 시험지에 쓸 수 있습니다.
- 시험지 만들기: 앞면은 뜻 쓰기, 영단어 쓰기, 복합 중에서 고르고 뒷면에는 자동으로 만든 응용문제가 들어갑니다. 범위, 문항 수, 순서 섞기, 복합 비율, 뒷면 수준을 정할 수 있습니다.
- 인쇄: 날짜·점수 칸과 통과 개수(앞면 단어의 85%)가 들어간 A4 양면 시험지와 정답지. 인쇄 창에서 PDF로 저장할 수 있습니다.
- 백업: 단어장과 시험지를 파일로 저장하고 불러옵니다.

## 무료로 동작하는 방식

기본은 요금이 나오지 않습니다.

- 사진·PDF는 이 기기의 브라우저 안에서 글자를 읽습니다(PaddleOCR). 사진을 서버나 다른 회사로 보내지 않습니다.
- 뒷면은 무료 예문과 사전에서 골라 만듭니다. 보기 고르기, 빈칸 채우기, 영영풀이 연결, 파생어의 네 유형입니다.
- 결과가 아쉬우면 화면의 요청문을 [Claude](https://claude.ai) 채팅에 보내고 답변을 붙여 넣을 수 있습니다. 이때는 연어와 지문 문제도 들어갑니다.

글자 인식 모델과 사전 자료는 저장소에 넣지 않고, `npm run dev`와 `npm run build`가 npm 패키지에서 꺼내 `public/ocr`, `public/data`에 만듭니다(`scripts/`).

## 실행

Node.js 22 이상이 필요합니다.

```sh
npm install
npm run dev                  # http://localhost:3000
```

| 환경 변수 | 용도 |
|---|---|
| `ANTHROPIC_API_KEY` | 선택. 넣으면 사진·PDF 읽기와 뒷면 만들기를 AI가 맡고, 쓴 만큼 요금이 나옵니다. |
| `APP_PASSCODE` | AI 기능을 쓸 때 확인하는 이용 코드. API 키를 넣고 인터넷에 올릴 때는 필수이며, 없으면 자동 기능이 막힙니다. |

키와 코드는 저장소에 올리지 않고 배포 서비스의 환경 변수에 넣습니다.

## 검사

```sh
npm test
npm run typecheck   # 처음에는 npm run build를 먼저 실행
npm run build
```

## 자료 출처

| 자료 | 쓰임 | 라이선스 |
|---|---|---|
| [Tatoeba](https://tatoeba.org) 예문 (`tatoeba-sentence-pairs-in-mandarin-chinese-english`) | 뒷면 예문 | CC BY 2.0 FR |
| `@langle/en-ko`, `@langle/en` | 한국어 뜻, 빈도, 활용형 | CC BY-SA 4.0 |
| WordNet 3.1 (`wordnet-db`) | 영영풀이, 파생어 | WordNet License |
| PaddleOCR PP-OCRv5 모델 (`@deepailab/ocr-recognizer-ko`, `pdfmarkdown-ppocrv5-models`) | 글자 인식 | Apache 2.0 |

`public/data`는 위 자료를 골라 합친 것으로, CC BY-SA 4.0을 따릅니다.

## 알아 둘 점

- 데이터는 지금 브라우저에만 저장됩니다(`lib/store.ts`). 기기끼리 이어지지 않으며, 2단계에서 수파베이스로 옮길 때 이 파일을 바꿉니다.
- 올린 사진과 파일 원본은 저장하지 않습니다.
- 자동으로 읽거나 만든 내용은 틀릴 수 있어 선생님이 확인하는 단계를 거칩니다.
