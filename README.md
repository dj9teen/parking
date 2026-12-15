# 내 주차 위치 (parking)

층수·기둥·메모·사진으로 내 주차 위치를 저장해 두는 웹 앱(PWA)입니다.
운행기록부 앱([car-log](https://dj9teen.github.io/car-log/))과 **저장소·PWA 범위(scope)·오프라인 캐시가 모두 분리된 독립 앱**입니다.

## 주소

- 앱: **https://dj9teen.github.io/parking/**
- 운행기록부: https://dj9teen.github.io/car-log/

## 휴대폰 홈 화면에 추가

1. 폰 브라우저(Chrome 또는 삼성 인터넷)로 https://dj9teen.github.io/parking/ 을 엽니다.
2. Chrome: 오른쪽 위 **⋮ → 홈 화면에 추가**(또는 '앱 설치') / 삼성 인터넷: **≡ → 현재 페이지 추가 → 홈 화면**.
3. 이름은 `주차위치`, 아이콘은 네이비·파란 바탕의 흰 `P`입니다. 추가하면 주소창 없이 앱처럼 열립니다.

이전 주소(`https://dj9teen.github.io/car-log/parking/`)로 만든 홈 화면 아이콘은 지우고 새 주소로 다시 추가해 주세요.
같은 `dj9teen.github.io` 도메인이라 **저장해 둔 주차 기록은 그대로 이어집니다**.

## 구성 파일

| 파일 | 설명 |
|---|---|
| `index.html` | 앱 본체 (B5~5F 층수 버튼, 기둥·메모·사진, 최근 기록, `localStorage` 저장) |
| `manifest.json` | PWA 매니페스트 — `id`·`start_url`·`scope` 모두 `/parking/` |
| `sw.js` | 전용 오프라인 캐시 `parking-v1.1.0` (지하주차장처럼 신호가 없어도 열림) |
| `parking-icon-192.png` · `parking-icon-512.png` | 홈 화면 아이콘 |
| `.nojekyll` | GitHub Pages Jekyll 처리 생략 |

## 참고

- 기록은 그 브라우저(기기) 안에만 저장되며 서버로 보내지 않습니다.
- 실내·지하에서는 GPS로 층수를 자동 감지할 수 없어, 내릴 때 버튼 한 번으로 저장하는 방식입니다.
