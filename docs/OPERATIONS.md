# 트립위키 운영 체크리스트

`tripwiki.wingcraft.co` 운영에 필요하지만 **코드로 끝낼 수 없는 일**(키·계정 발급, 사업 결정, 외부 발표 대기)을 한곳에 모았습니다. GitHub 이슈 #1, #2, #5, #6, #8을 닫으면서 남은 항목을 이 문서로 옮겼습니다. 항목을 처리하면 체크하고, 코드 변경이 필요하면 PR로 진행합니다.

최종 갱신: 2026-12-02 (신규 도시 6곳 확장 34→40, 오전 1회 갱신·캐시 우선 서빙·실시간 RPM 제한·기준 시각 안내 #27, GA4·Microsoft Clarity 연결 #21 반영)

## 1. 사용자 조치가 필요한 설정

| 항목 | 지금 상태 | 할 일 | 관련 |
| --- | --- | --- | --- |
| 외교부 여행경보 API | `MOFA_API_KEY` 미설정. 40개 도시 경보 `not_configured`. UAE는 검수일 기준 3단계 배너로 임시 대응 중 | 공공데이터포털에서 외교부 여행경보 API 키 발급 → 아래 [키 적용 절차](#키-적용-절차) | #2 |
| Open-Meteo 상업 플랜 | 무료(비상업) 엔드포인트 사용 중 | 광고·제휴 수익이 생기기 **전에** 상업 플랜 키를 받아 `OPEN_METEO_API_KEY` 설정 | #1, #6 |
| Travelpayouts 항공권 시세 API | 2026-12-01 운영 적용 완료 (`TRAVELPAYOUTS_API_TOKEN`, `TRAVELPAYOUTS_MARKER=815074`). 33개 노선 중 32개 수집 (`SEL→ZRH` 인터라켄은 현재 캐시된 왕복 시세 없음) | 매일 06:30 KST 자동 동기화로 히스토리 누적 및 미수집 노선 자동 보충. 7일 누적 시 최근 7일 기준 평균 시세로 자동 전환 | #5, #6 |
| Travelpayouts Drive & 브랜드 카드 | 2026-12-01 적용 완료 (PR #23 Drive, PR #24 Klook·Airalo·Kiwitaxi·Aviasales). Booking.com·Trip.com·GetYourGuide·DiscoverCars·Agoda 승인 대기 중 | 승인되면 `config/affiliates.json`의 `travel_brands`에 숙소·렌터카 카드 추가 | #6 |
| AdSense | `adsense_client`·`adsense_slot` 비어 있음. 모듈 2개마다 슬롯 자리만 있고 아무것도 렌더링하지 않음 | 승인 후 `config/affiliates.json`에 입력. 유럽권 방문자가 있으면 Google 인증 동의 관리(CMP) 설정. 개인정보처리방침의 "광고 활성화 전 동의 절차" 문구와 맞출 것 | #6 |
| ads.txt | `tripwiki.wingcraft.co/ads.txt`, `wingcraft.co/ads.txt` 모두 404 | AdSense 승인 후 **루트 도메인** `wingcraft.co/ads.txt`에 판매자 레코드 게시. 이 서비스의 `ADS_TXT_CONTENT`도 같은 값으로 설정 | #1, #6 |
| 방문 분석 | GA4·Microsoft Clarity 연결 코드 반영(#21). `GA4_MEASUREMENT_ID`·`CLARITY_PROJECT_ID` 미설정이면 스크립트를 불러오지 않음 | GA4 웹 스트림 측정 ID와 Clarity 프로젝트 ID를 만들어 `.env`에 추가 → `docker compose up -d` → `/api/bootstrap`의 `analytics` 확인 | #21 |
| 검색 등록 | 신규 도메인 미등록 | Google Search Console, 네이버 서치어드바이저에 `tripwiki.wingcraft.co` 등록, `sitemap.xml` 제출 | #6 |
| 쿠팡 파트너스 링크 | ~~링크 대기 상품 6개~~ 2026-11-30 연결 완료 (PR #15) | 새 상품은 `gear_items`에 추가하고 `url`이 비어 있으면 자동으로 숨겨집니다. 파일을 교체했다면 `docker compose restart` (README 참고) | 나라별 필수템 |
| 홈서버 배포 방식 | CI가 GHCR(`ghcr.io/casewingit/trip`)에 이미지를 게시(`.github/workflows/ci.yml`). 서버의 `home-deployer` 설치·초기화 후 5분마다 자동 배포 | `linux-server-setting/deployer/README.md` 절차대로 서버에 `home-deployer` 1회 설치 후 `home-deployer init trip <현재 SHA>` 실행 | #1 |

### 키 적용 절차

```bash
# 홈서버
cd /srv/users/hyojin/trip
echo 'MOFA_API_KEY=발급받은키' >> .env   # 또는 OPEN_METEO_API_KEY=...
```

`docker-compose.yml`은 두 키를 빈 기본값으로 이미 넘기므로, `.env`에 값만 넣으면 됩니다.

```bash
docker compose up -d
docker exec hyojin-trip python -c "import urllib.request as u; print(u.urlopen(u.Request('http://127.0.0.1:8000/api/admin/sync', method='POST'), timeout=180).read()[:200])"
```

확인: `https://tripwiki.wingcraft.co/api/trip?to=ae-dubai`에서 `advisory.mofa_state`가 `available` 또는 `regional`이면 적용된 것입니다.

## 2. 결정이 필요한 항목 (#6 전략 제안)

- [ ] 90일 실측 시작 여부와 시작일(측정 기준일은 리브랜딩 배포일 2026-11-28 이후). 1번의 방문 분석·검색 등록이 선행돼야 함
- [ ] 여행 전용 고단가 제휴(트립닷컴, 클룩, eSIM 등) 도입 여부. 도입하면 `travel_partners`·`country_picks`에 연결
- [ ] 도메인 구조: 서브도메인 유지 vs `wingcraft.co/trip` 서브폴더 이전. 색인이 쌓이기 전에 결정하는 편이 비용이 적음
- [x] 항공권 참고 가격(5-B) 데이터 소스: Travelpayouts (Aviasales) Data API v3 공식 제휴 API 적용 완료 (2026-12-01, PR #20 + 운영 활성화)
- [ ] 2호 프로젝트 후보 우선순위

## 3. 정기 검수

| 데이터 | 주기 | 다음 할 일 |
| --- | --- | --- |
| 입국 규정 `backend/app/entry_rules.py` | 분기 1회 + 시행일 임박 항목 수시 | 중국 30일 무비자 2028-12-31 연장 반영 완료(2026-12-01, 12월 예약 작업 `trip-china-visa-free-check` 종료 가능). EU ETIAS 시행 공지 및 각국 수수료 분기 점검 |
| 공관 연락처 `seed_data.py` | 분기 1회 | `backend/tests/test_fact_check.py`의 값을 각 공관 페이지와 대조 |
| 공휴일 보강 `backend/app/holiday_supplements.py` | 각국 다음 해 발표 시 | 2028년분: 태국 BOT(8월경), 대만 DGPA(5~9월), 인도네시아 SKB(9월경), 필리핀 포고(9월경), 베트남 내무부(10월경), 중국 국무원(11월경) |
| 말레이시아 공휴일 | 1회 | 공식 PDF `https://www.kabinet.gov.my/storage/2026/08/HKA_2027.pdf`(연방 + 사바)를 읽어 `MY` 보강 추가. 이번 검수 때는 서버가 접속을 거부함 |
| 이슬람 명절(UAE·필리핀·인도네시아 확정일) | 각국 확정 발표 시 | UAE 내각, 필리핀 별도 포고, 인도네시아 종교부 결정 확인 후 추가 |

검수 원칙: 공식 문서를 사람이 직접 읽고 옮깁니다. 스크래핑, CAPTCHA 우회, 외부 사이트 자동 대량 조회는 하지 않습니다.

## 4. 배포 절차

평소에는 자동 배포입니다. `main`에 머지하면 CI(`.github/workflows/ci.yml`)가 테스트 후 `ghcr.io/casewingit/trip:sha-<커밋>` 이미지를 올리고, 홈서버의 `home-deployer`가 5분 안에 백업·동기화·교체·헬스체크를 수행합니다.

비상시 수동 배포(자동 배포기가 꺼져 있거나 멈췄을 때):
> 수동 배포 전에 자동 배포 타이머가 켜져 있다면 멈춥니다: `sudo systemctl stop home-deployer@hyojin.timer`. 끝나면 다시 켭니다: `sudo systemctl start home-deployer@hyojin.timer`.

1. PR 머지
2. 서버 파일이 직전 배포 커밋과 같은지 해시로 확인(서버에서 직접 고친 파일이 없는지)
3. 바뀐 파일을 `../trip-backups/pre-<커밋>-<시각>.tgz`로 백업한 뒤 `git archive`로 교체
4. `docker compose up -d --build` → `hyojin-trip` healthy 확인
5. `config/affiliates.json`을 교체했다면 `docker compose restart`(재빌드 시에는 불필요). 컨테이너 안 해시가 서버 파일과 같은지 확인
6. 공휴일·경보 수집 구조가 바뀐 경우에만 위의 수동 동기화 실행
7. 운영 URL에서 확인한 뒤 관련 이슈에 결과 댓글
