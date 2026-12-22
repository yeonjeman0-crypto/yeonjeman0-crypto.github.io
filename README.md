# SAMJOO SM CO., LTD. / DORIKO LIMITED Corporate Website

삼주에스엠·도리코의 정적 기업 웹사이트입니다. 이 저장소가 개발 소스와 운영 배포의 단일 기준 저장소입니다.

- 운영 사이트: <https://www.samjoosm-doriko.com>
- 배포 방식: GitHub Pages, `main` 브랜치의 저장소 루트
- 애플리케이션 서버·데이터베이스: 없음
- 콘텐츠 데이터: `data/*.json`

## 중요 배포 원칙

`CNAME`에는 운영 도메인이 연결되어 있습니다. 파일을 삭제하거나 값을 변경하면 운영 사이트가 중단될 수 있습니다.

사이트는 저장소 루트에서 바로 배포됩니다. 별도의 `frontend/`, `dist/`, `build/` 배포 디렉터리를 만들거나 다른 저장소의 산출물로 루트 파일을 덮어쓰지 마세요.

## 로컬 실행

Node.js 18 이상이 필요합니다.

```bash
npm ci
npm run dev
```

브라우저에서 <http://127.0.0.1:4000>을 엽니다. `index.html`을 `file://`로 직접 열면 브라우저 CORS 정책 때문에 JSON 데이터를 읽지 못할 수 있습니다.

## 검증

```bash
# JSON, 선대 데이터, 내장 폴백 데이터, 운영 도메인 점검
npm run build

# 360/390/768px 화면과 모바일 메뉴 점검
npm run audit:mobile

# 모션 점검: 첫 화면 정지 버튼, 안전관리 단계, 첫 화면·스크롤 등장 깜빡임,
# 숨은 채 남는 요소(정지·언어 전환·인쇄), 티커
npm run audit:motion
# 한 항목만: npm run audit:motion -- --only=ticker

# 전체 점검
npm run audit
```

`npm run build`는 배포 파일을 생성하거나 수정하지 않습니다. GitHub Pages의 루트 배포 구조를 보호하기 위해 콘텐츠 검증만 수행합니다.

## 구조

```text
.
├── CNAME                 # 운영 도메인 — 삭제/변경 금지
├── index.html            # 운영 페이지
├── THIRD-PARTY-LICENSES.txt  # 바다 셰이더에 쓴 공개 소스 라이선스 — 삭제 금지
├── css/
│   ├── style.css         # 기본값(글자 크기·색·간격), 머리글, 버튼
│   ├── voyage.css        # 첫 화면 항해 필름, 티커, 관리 현황, 회사소개
│   └── sections.css      # 나머지 구역(페이지 순서)
├── js/
│   ├── main.js           # 데이터 표시, 메뉴, 언어 전환
│   ├── motion.js         # 모션 엔진(Anime.js): 켜짐·꺼짐, 등장, 스크롤 연동
│   ├── voyage.js         # 첫 화면 항해 필름
│   ├── fleet-stage.js    # 선대현황 항해 화면(선박별 3구도)
│   ├── fleet-sea.js      # 실시간 바다(WebGL2): 파도, 항적, 반사, 날씨
│   ├── fleet-scenes.js   # 배마다 다른 바다·하늘·날씨 값
│   ├── fleet-ships.js    # 배 그림의 촬영 위치 값(자동 생성)
│   ├── sea-scene.js      # 다른 구역에서 쓰는 실시간 바다
│   ├── sections.js       # 구역별 효과
│   ├── strengths.js      # 관리 역량: 한 틀에서 네 역량 자동 교체(스크롤과 무관)
│   ├── pen.js            # 신조선 감리: 만년필로 배 도면을 그리는 효과
│   ├── vendor/           # Anime.js 4.5.0 + MIT 라이선스
│   ├── i18n.js
│   ├── api.js
│   ├── icons.js
│   └── data.js           # file:// 환경용 내장 데이터 폴백
├── data/                 # 콘텐츠 기준 데이터(JSON)
├── images/
├── downloads/
├── scripts/
│   ├── dev-server.mjs
│   ├── content-audit.mjs
│   ├── mobile-audit.mjs
│   ├── motion-audit.mjs
│   └── copy-motion-vendor.mjs
└── package.json
```

## 모션 그래픽

첫 화면, 선대현황, 운영 관리 체계, 주요 서비스, 맨 아래 구역에서 배 그림 아래로 실시간 바다가 움직입니다.
배 그림은 실선 사진·도면으로 보정한 모형을 배마다 3구도로 만든 것이고, 바다·항적·반사·날씨는 브라우저가 계산합니다.

- 모션은 운영체제의 동작 줄이기 설정과 관계없이 기본으로 켜집니다. 방문자는 머리글과 첫 화면의
  정지 버튼으로 모든 움직임을 멈출 수 있고, 선택은 그 브라우저에 저장됩니다(`localStorage samjoo-motion`).
- 멈춘 상태, 인쇄, WebGL2가 없는 기기에서는 같은 장면의 완성 그림이 나오고 글은 모두 그대로 보입니다.
- 장면 전환은 느린 디졸브만 씁니다. 밀어내기·물결·확대 전환은 쓰지 않습니다.
- 첫 화면 필름은 글 구역(첫 화면·수치 네 개·회사소개)마다 장면 목록이 있습니다(`FILM`, `js/voyage.js`).
  머물러 있으면 11초마다 다음 배·다른 각도로, 글이 넘어가면 그 구역의 장면으로 바뀝니다. 배가 먼저 옅어지고
  바다와 하늘이 바뀐 뒤 다음 배가 나타나므로 두 척이 한 화면에 함께 나오지 않습니다. 회사소개 문구 다음에는
  필름이 페이지 배경색으로 바뀌고 그 위로 글이 이어집니다.
- 다른 구역이 바다를 쓰는 동안 첫 화면에는 마지막 장면이나 완성 그림이 남습니다. 다시 돌아오면 그 그림 위로
  실시간 바다가 천천히 겹칩니다.
- 글 뒤의 어두운 바탕은 `css/voyage.css`의 `.voyage__shade--*`, 색은 `js/voyage.js`의 `SCRIM`에서 정합니다.
  장면을 바꾸면 글자 대비(4.5, 큰 글자 3 이상)를 다시 확인합니다.
- 바다 화면은 페이지 전체에서 두 장만 만들고, 보이는 구역이 이어받아 씁니다(`SeaPool`, `js/fleet-sea.js`).
  화면 밖과 백그라운드 탭에서는 계산하지 않습니다.
- 구역 효과를 더할 때는 `CompanyMotion.section('<구역 id>', (element, tools) => 되돌리기)`로 등록합니다.
  켜짐·꺼짐과 언어 전환은 엔진이 처리합니다.
- 먼 구역으로 이동: 도착 구역의 바탕색 막이 화면을 덮은 동안 위치 변경(`passTo`, `js/main.js`). 두 구역이 겹쳐 보이는 순간 없음.
- 어두운 배의 밝기: `js/fleet-scenes.js`의 `light`·`fill`. 값 변경 시 `images/fleet/voyage/`와 `vessels/<선명>-still.webp`의
  완성 그림도 다시 제작.
- 라이브러리는 외부 CDN 대신 `js/vendor/`에서 제공하며 MIT 라이선스를 함께 보관합니다.
  버전 파일을 다시 만들 때는 `npm ci && npm run motion:vendor`를 실행합니다.
- 바다 셰이더는 공개 소스 13건을 고쳐 썼습니다. 출처와 라이선스 전문은 `THIRD-PARTY-LICENSES.txt`에 있습니다.
- 하늘은 Poly Haven(CC0) 사진 또는 제작한 그림입니다. 바다·하늘·항구는 장면이며 실제 항로나 운항 위치를
  나타내지 않습니다.

### 배 그림

| 위치 | 내용 |
| --- | --- |
| `images/fleet/vessels/<선명>-<구도>-2200.webp`, `-1200.webp` | 투명 배경 배 그림(큰 화면·작은 화면) |
| `images/fleet/vessels/<선명>-<구도>-gap.png` | 카메라에서 선체 각 부분까지의 거리(시점 이동용) |
| `images/fleet/vessels/<선명>-still.webp` | WebGL2가 없는 기기용 완성 그림 |
| `images/fleet/skies/` | 장면별 하늘 |
| `images/fleet/voyage/first*.webp` | 첫 장면의 완성 그림, 화면 비율별 5종. 실시간 첫 장면과 같은 자리에 놓임 |
| `images/fleet/voyage/<선명>-<구도>.webp` | 필름의 나머지 완성 그림 |
| `images/fleet/voyage/*-sea.webp` | 위 그림에서 배만 뺀 바다와 하늘 |
| `images/fleet/profiles/` | 선박 목록용 측면 그림(전 선박 같은 축척) |
| `images/sections/why-<이름>.webp`, `why-<이름>-sea.webp` | 관리 역량 그림 4장과 배만 뺀 같은 바다. `-s`는 작은 화면용 |

배 그림을 바꾸면 `js/fleet-ships.js`의 값도 함께 바뀌어야 바다와 배가 맞습니다.
`js/voyage.js`에서 첫 장면의 구도(`KINDS`, `FILM`)를 바꾸면 `first*.webp`도 다시 만들어야 이어집니다.
`js/fleet-ships.js`와 `js/fleet-scenes.js`에 없는 선박은 관리 선박 목록과 숫자에만 나오고 항해 화면에는 나오지 않습니다. 목록의 측면 그림은 `images/fleet/profiles/`의 파일과 `js/main.js` `LIST_ONLY`의 전장으로 표시됩니다.

## 콘텐츠 수정

1. `data/*.json`을 수정합니다.
2. 선대 정보 변경 시 `js/data.js`의 내장 폴백도 함께 갱신합니다.
3. `npm run audit`를 통과시킵니다.
4. 변경 내용을 검토한 뒤 `main`에 병합합니다.

`scripts/content-audit.mjs`는 모든 JSON의 문법, 선박·선주 데이터, `data/fleet.json`과 `js/data.js`의 선대 정보 일치 여부, `CNAME` 및 canonical 도메인을 확인합니다.

## 회사 방침 (index.html `#policy`)

`index.html`의 `#policy` 섹션에 통합경영시스템 주 매뉴얼 `MM-00`의 방침 3건 전문을 게시합니다.

| 문서 | 방침 |
| --- | --- |
| `MM-00 F-5` | 회사의 안전, 보건, 품질 및 환경보호 방침 (SHQE Policy of Company) |
| `MM-00 F-6` | 마약 및 알코올 통제 방침 (Drug & Alcohol Control Policy) |
| `MM-00 F-8` | 윤리경영 방침 (Corporate Policy of Ethical Management) |

ISO 14001:2015 5.2는 환경방침을 이해관계자가 취득할 수 있도록 요구하며(9001 5.2.2·45001 5.2는 `as appropriate` 조건부), 이 섹션이 그 공개 경로입니다. 따라서 다음을 지켜주세요.

- 본문은 사내 승인 원본과 **글자 단위로 동일**해야 합니다. 홍보 문구로 다듬지 마세요.
- 방침 개정 시 `Rev.`, 시행일자, 본문을 원본과 함께 갱신합니다.
- 제출용 주소는 `https://www.samjoosm-doriko.com/#policy` 입니다. 섹션 `id`와 방침별 앵커(`#shqe`, `#ethics`, `#drug`)를 바꾸지 마세요.
- 별도 페이지(`policy.html`)로 분리하지 마세요. 메인 화면에서 바로 열리는 것이 요구사항입니다.
- 화면에는 제목 3건이 보이고, 제목이나 `방침 전문` 단추를 누르면 전문이 펼쳐집니다. 접속은 항상 첫 화면에서 시작하고(`index.html` 첫 스크립트), 방침 주소만 예외입니다. `#shqe`, `#drug`, `#ethics` 주소로 들어오면 그 방침은 펼친 상태이고, 인쇄물에는 항상 전문이 들어갑니다.

`npm run build`가 `MM-00 F-5/F-6/F-8`, `Rev. 1.2`, 시행일자, ISO 45001 5.2 f)(근로자 협의·참여)와 ISO 14001 오염방지에 해당하는 조항 문구가 남아 있는지 검사합니다. 방침을 임의로 손대면 감사에서 실패합니다.

원본은 사내 통합경영시스템(IMS) 주 매뉴얼에 있습니다.

## 배포

`main`에 반영된 루트 파일이 GitHub Pages에서 배포됩니다. 배포 후 다음을 확인하세요.

- <https://www.samjoosm-doriko.com> HTTPS 접속
- 한국어/영어 전환
- 모바일 메뉴와 주요 섹션 링크
- 이미지·JSON·입사지원서 다운로드
- 브라우저 콘솔 오류 유무

© 2026 SAMJOO SM CO., LTD. All rights reserved.
