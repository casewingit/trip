# Trip Briefing (`trip.wingcraft.co`)

매일 오전 **06:30 (KST)** 에 전 세계 주요 여행지의 **날씨·7일 예보·대기질·환율·여행 위험경보·현지 공휴일**을 자체 SQLite DB에 자동 수집해 두고, 방문자가 원하는 여행지와 출발국(내 나라)을 선택하면 즉시 한눈에 브리핑해 주는 초경량 여행 대시보드입니다.

## 주요 기능

- **매일 오전 자동 DB 동기화 (`06:30 KST`)**
  - **날씨 & 7일 예보 + 미세먼지(AQI)**: Open-Meteo API
  - **환율**: ExchangeRate-API (`USD` 기준 160+ 통화 → 출발국↔여행지 자동 환산)
  - **위험경보**: 외교부 기준 안전 가이드 + 미국 국무부(US State Dept) 실시간 경보 RSS (+ 선택 `MOFA_API_KEY` 연동)
  - **다가오는 현지 공휴일**: Nager.Date Public Holidays API
- **출발국(내 나라) ⇄ 여행지 실시간 비교 & `localStorage` 자동 저장**
  - 선택한 내 나라·여행지·즐겨찾기·출국 체크리스트가 브라우저 `localStorage`에 저장되어 재방문 시 바로 열립니다.
  - 서머타임이 자동 반영되는 실시간 시계, 정확한 시차, 24시간 "지금 서로 몇 시?" 비교 바 제공
  - 출발국 기준 플러그/전압 호환 여부 자동 판정 (`어댑터 불필요` vs `어댑터 필요`)
- **여행 맞춤 쿠팡 파트너스 & 제휴 광고 슬롯**
  - 여행지 특성(전압·수질·치안·장거리 비행)과 오늘 날씨(강수·자외선)에 따라 맞춤 준비물 자동 추천
  - `config/affiliates.json` 파일만 수정하면 코드 재빌드 없이 쿠팡 파트너스 링크·eSIM/보험 제휴 링크·Google AdSense ID를 바로 반영할 수 있습니다.

## 홈서버 배포 방법 (`127.0.0.1:9002` → `trip.wingcraft.co`)

```bash
cd /srv/users/hyojin/trip
mkdir -p data
docker compose up -d --build
```

## 쿠팡 파트너스 / 광고 링크 교체 방법

`config/affiliates.json` 파일의 `gear_items[].url`, `travel_partners[].url`, `adsense_client`, `adsense_slot`을 본인 링크/코드로 수정한 뒤 저장하면 **컨테이너 재시작 없이 즉시 반영**됩니다.

## 수동 DB 동기화 (서버 내부)

```bash
curl -X POST http://127.0.0.1:9002/api/admin/sync
```
