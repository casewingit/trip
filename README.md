# 트립위키 · TripWiki (`tripwiki.wingcraft.co`)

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

## CI/CD 및 홈서버 배포 (`127.0.0.1:9002` → `tripwiki.wingcraft.co`)

- 워크플로: [`.github/workflows/ci.yml`](.github/workflows/ci.yml)
  - PR과 `main` 푸시 때 `ubuntu-latest`에서 프런트엔드 빌드(`tsc -b && vite build`)와 `pytest`로 검증합니다.
  - `main` 푸시에서 테스트를 통과하면 Docker 이미지를 `ghcr.io/casewingit/trip:sha-<커밋>`과 `:main`으로 GHCR에 올립니다.
- 홈서버의 `home-deployer`가 5분마다 확인해 새 이미지가 있으면 받아서 교체합니다. 서버에서는 빌드하지 않습니다.
  - 결과는 이 저장소 이슈(`deploy:success` / `deploy:failed`)로 남습니다.
  - 배포기 설명: [casewingit/linux-server-setting `deployer/`](https://github.com/casewingit/linux-server-setting/tree/main/deployer)
- 비상시 수동 빌드·배포는 [`docs/OPERATIONS.md`](docs/OPERATIONS.md) 4장을 따릅니다:

```bash
cd /srv/users/hyojin/trip
mkdir -p data
docker compose up -d --build
```

## 쿠팡 파트너스 / 광고 링크 교체 방법

`config/affiliates.json` 파일의 `gear_items[].url`, `travel_partners[].url`, `country_picks`, `adsense_client`, `adsense_slot`을 본인 링크/코드로 수정합니다.

- 서버 파일을 **그 자리에서 수정**(같은 파일에 덮어쓰기)하면 요청마다 다시 읽으므로 재시작 없이 반영됩니다.
- 파일을 **새 파일로 교체**(`git archive`, `scp`, 저장 시 새 파일을 만드는 편집기)하면 단일 파일 볼륨 마운트가 옛 파일을 계속 가리킵니다. 이때는 `docker compose restart`가 필요합니다.
- 확인: `docker exec hyojin-trip python -c "import hashlib;print(hashlib.sha1(open('/app/config/affiliates.json','rb').read()).hexdigest()[:12])"`의 값이 서버 파일 해시와 같아야 합니다.

## 수동 DB 동기화 (서버 내부)

```bash
curl -X POST http://127.0.0.1:9002/api/admin/sync
```

## 공개 문서·검색 인프라

- `/`는 40개 도시 색인, `/city/{seed-id}`는 공유할 수 있는 도시 브리핑 URL입니다. 도시 URL이 브라우저의 저장 도시보다 우선합니다. 표준 URL에는 출발국 쿼리를 포함하지 않습니다.
- 일반 조회(`/api/bootstrap`, `/api/trip`)는 매일 오전 `06:30 KST` 1회 수집된 SQLite 스냅샷과 인메모리 캐시로 응답합니다. 실시간 재조회가 필요할 때는 `POST /api/trip/refresh`가 전역·클라이언트별 RPM 및 대상별 쿨다운(`REALTIME_REFRESH_RPM`, `REALTIME_CLIENT_RPM`, `REALTIME_COOLDOWN_SEC`)을 적용하고, 제한 초과나 외부 지연 시에도 마지막 정상 캐시와 기준 시각(`freshness`)을 그대로 표시합니다.
- FastAPI는 초기 HTML의 메타·JSON-LD·브리핑을 렌더링하고, Vite 번들이 설치되어 있으면 React가 기존 도구 화면을 표시합니다. 배포 이미지에는 같은 리비전의 프런트 빌드를 사용하세요. 도시 `dateModified`/`lastmod`는 문서 작성·편집일에 근거하며, 개별 정보의 원문 검수일과는 구분합니다.
- `PUBLIC_BASE_URL`은 canonical·사이트맵·크롤러 안내의 공개 기준 주소입니다(기본 `https://tripwiki.wingcraft.co`). `ADS_TXT_CONTENT`에는 승인된 판매자 레코드만 넣으세요. 비어 있으면 `/ads.txt`는 404입니다. 이 설정은 광고 표시를 켜지 않습니다.
- 신뢰·정책 문서는 `/about`, `/sources`, `/privacy`, `/terms`에 있습니다. `.venv/bin/pytest -v backend/tests`는 자동 수집을 시작하지 않고 문서 및 브리핑 API를 검증합니다.

## 운영 체크리스트

키·계정 설정, 결정 대기 항목, 정기 검수 일정, 배포 절차는 [`docs/OPERATIONS.md`](docs/OPERATIONS.md)에 있습니다.
