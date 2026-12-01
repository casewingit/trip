"""Dated, passport-specific editorial facts; never infer nationality from origin."""

REVIEW_DATE = '2026-11-27'


def mofa_page(number):
    return f'https://www.0404.go.kr/ntnSafetyInfo/{number}/detail'


RECHECK_DATE = '2026-11-30'
MONTHLY_CHECK_DATE = '2026-12-01'


def rule(summary, label, url, *evidence, verified_at=REVIEW_DATE):
    return dict(summary=summary, passport='KR', purpose='단기 관광',
                verified_at=verified_at, official_sources=[url, *evidence], link_label=label)


ESTA_FEES = 'https://www.federalregister.gov/d/2026-20185'
SCHENGEN = rule('솅겐 단기 관광은 180일 중 최대 90일. 대상 여행자는 외부 국경에서 EES 출입국 및 생체정보 등록. ETIAS는 검수일 현재 미시행으로 신청하거나 결제하지 않습니다.',
                'EU EES 안내', 'https://travel-europe.europa.eu/ees_en', 'https://travel-europe.europa.eu/etias_en',
                verified_at=MONTHLY_CHECK_DATE)
ENTRY = {
    'TW': rule('단기 관광 최대 90일. 종이 입국신고서 대신 온라인 TWAC 필수. 무료이며 도착일 포함 7일 이내 공식 사이트에서 제출합니다.',
               'TWAC 무료 신고', 'https://twac.immigration.gov.tw', mofa_page(372)),
    'ID': rule('한국 일반여권 단기 관광: 도착비자 또는 e-VOA(30일, IDR 500,000). 별도로 무료 All Indonesia 통합 신고(세관, 검역 등)와 발리 관광세 IDR 150,000(면제 대상 제외)를 확인하세요.',
               'All Indonesia 통합 신고', 'https://allindonesia.imigrasi.go.id/', 'https://evisa.imigrasi.go.id/', 'https://lovebali.baliprov.go.id/', mofa_page(181)),
    'TH': rule('한국 일반여권 단기 관광은 최대 90일 무비자. 입국 시 종이 신고 대신 TDAC 필수. 도착일 포함 3일 이내(금요일 도착: 수~금) 무료 제출. 입국심사 없는 환승 등은 제외되며 유료 대행 사칭에 주의하세요.',
               'TDAC 무료 신고', 'https://tdac.immigration.go.th/', mofa_page(260)),
    'CN': rule('한국 일반여권 단기 관광은 중국 외교부와 주한중국대사관 공지(2026-12-01) 기준 2028-12-31까지 최대 30일 무비자. 전자 입국신고서는 중국 이민관리국에서 작성하며, 이용이 어려우면 입국장 작성 방법을 확인하세요.',
               '중국 이민관리국 입국신고', 'https://s.nia.gov.cn/ArrivalCardFillingPC/',
               'https://www.mfa.gov.cn/wjbzwfwpt/kzx/tzgg/202612/t20261201_12070696.html',
               'https://kr.china-embassy.gov.cn/yhjl/202612/t20261201_12070827.htm',
               mofa_page(189),
               'https://www.singaporeair.com/en_UK/sg/travel-info/baggage/baggage-restrictions/',
               verified_at=MONTHLY_CHECK_DATE),
    'VN': rule('한국 일반여권 단기 관광은 최대 45일 무비자(여권 잔여 유효기간 6개월 이상). 입국 전 도착 72시간 이내 베트남 이민국 공식 포털에서 사전입국신고(PAI)를 무료로 제출하세요. 다낭공항은 2026-10-20부터 외국인 전원 의무이며, 다른 국제공항도 출발 전 적용 여부를 확인하세요. 미신고 시 현장 신고는 가능하지만 입국심사가 지연될 수 있고, 유사 사이트에 개인정보를 입력하지 마세요.',
               '베트남 사전입국신고(PAI)', 'https://prearrival.immigration.gov.vn/',
               'https://overseas.mofa.go.kr/vn-danang-ko/brd/m_22965/view.do?seq=328', 'https://evisa.gov.vn/',
               verified_at=RECHECK_DATE),
    'US': rule('비자면제프로그램 요건을 충족하는 전자여권 여행자는 ESTA 사전 승인 후 최대 90일. 2026-10-16부터 승인 USD 40.62(거절 시 처리비 USD 10.62). 방문비자로 여행하면 별도 ESTA 불필요.',
               'CBP ESTA 신청', 'https://esta.cbp.dhs.gov/', ESTA_FEES,
               verified_at=MONTHLY_CHECK_DATE),
    'GU': rule('괌과 북마리아나에만 관광하는 적격자는 최대 45일 G-CNMI ETA(무료) 또는 유효한 ESTA로 입국. 유효한 방문비자 또는 ESTA 보유자는 G-CNMI ETA 중복 신청 불필요. 미국 본토 여행에는 괌 전용 허가를 사용할 수 없습니다.',
               'CBP G-CNMI ETA', 'https://g-cnmi-eta.cbp.dhs.gov/', mofa_page(69), 'https://www.federalregister.gov/d/2024-00645'),
    'GB': rule('단기 관광 ETA GBP 20. 입국심사를 거치는 환승에도 필요하지만 입국심사 없는 airside 환승은 제외. 유효한 영국 비자나 체류 허가 보유자는 별도 ETA 불필요.',
               '영국 정부 ETA', 'https://www.gov.uk/eta',
               verified_at=MONTHLY_CHECK_DATE),
    'NZ': rule('비자면제 단기 관광 NZeTA: 공식 앱 NZD 17 / 웹 NZD 23 + 방문객 IVL NZD 100(합계 117 / 123). 입국 없는 적격 환승은 IVL 면제. 비자, 거주 자격 등 예외는 이민국 확인.',
               '뉴질랜드 이민국 NZeTA', 'https://www.immigration.govt.nz/visas/new-zealand-electronic-travel-authority-nzeta/', mofa_page(25)),
    'AU': rule('한국 일반여권 단기 관광 ETA(601): 공식 Australian ETA 앱 서비스 요금 AUD 20, 별도 비자 신청료 없음. 이미 유효한 방문 비자가 있으면 ETA를 중복 신청하지 않습니다.',
               '호주 내무부 ETA', 'https://immi.homeaffairs.gov.au/visas/getting-a-visa/visa-listing/electronic-travel-authority-601',
               verified_at=MONTHLY_CHECK_DATE),
    'CA': rule('비자면제 일반여권의 항공 입국 및 항공 환승 eTA는 CAD 7. 육로/해로 입국 또는 유효한 캐나다 방문비자 소지자는 별도 eTA 불필요.',
               '캐나다 이민부 eTA', 'https://www.canada.ca/en/immigration-refugees-citizenship/services/visit-canada/eta.html', mofa_page(204),
               verified_at=MONTHLY_CHECK_DATE),
    **dict.fromkeys(('FR', 'IT', 'ES', 'CH', 'CZ', 'DE'), SCHENGEN),
}

SAFETY_REVIEWS = {
    # country_level: a country-wide level confirmed at review time, shown dated when the live feed is off.
    'AE': dict(summary='검수 당시 UAE 전 지역 3단계(출국권고). 주두바이총영사관도 단기체류자에게 긴급한 용무가 아니면 출국을 권고하고 있습니다. 출발 전 현행 경보를 다시 확인하세요.', verified_at=MONTHLY_CHECK_DATE,
               country_level=3,
               official_sources=[mofa_page(135), 'https://overseas.mofa.go.kr/ae-dubai-ko/index.do']),
    'MY': dict(summary='사바 동부 도서 및 동부 해안 일부는 3단계(출국권고). 코타키나발루 시내 전체에 적용되는 단계가 아닙니다. 이동 지역의 지도 경계를 확인하세요.', verified_at=REVIEW_DATE, official_sources=[mofa_page(56)]),
}
