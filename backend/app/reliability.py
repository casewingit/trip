"""Pure projections shared by bootstrap and city details."""
import re
from datetime import datetime, timedelta, timezone

LEVELS = {1: '여행유의', 2: '여행자제', 3: '출국권고', 4: '여행금지'}


def advisory_view(code, feeds, configured):
    def feed(provider):
        value = feeds.get((code, provider), {'records': [], 'last_good_at': None, 'state': 'unavailable'})
        state = value['state'] if configured else 'not_configured'
        if state == 'available' and datetime.now(timezone.utc) - datetime.fromisoformat(value['last_good_at']) > timedelta(hours=30):
            state = 'stale'
        return {**value, 'state': state}

    normal, special = feed('mofa'), feed('mofa_special')
    rows = normal['records']
    level = None
    if not configured:
        state, label = 'not_configured', '외교부 자동 수집 미설정'
    elif normal['state'] != 'available' or special['state'] != 'available':
        state, label = 'unavailable', '최신 경보 확인 필요'
    elif not rows and not special['records']:
        state, label = 'no_records', '응답에 경보 없음 (원문 확인)'
    elif (len(rows) == 1 and not special['records'] and rows[0].get('region_ty') in ('전체', '전지역', '전 지역', '전국')
          and str(rows[0].get('alarm_lvl')) in ('1', '2', '3', '4')):
        level = int(rows[0]['alarm_lvl'])
        state, label = 'available', f'{level}단계 {LEVELS[level]}'
    else:
        state, label = 'regional', '지역별/특별 경보 원문 확인'
    return dict(mofa_state=state, mofa_label=label, mofa_level=level,
                mofa_summary=rows[0].get('remark') if level else None,
                mofa_feed=normal, mofa_special_feed=special)


def power_view(origin, dest):
    src, dst = set(origin['plug_types']), set(dest['plug_types'])
    pin = 'compatible' if src == dst else 'partial' if src & dst else 'adapter_needed'
    match = re.fullmatch(r'(\d+)V\s*/\s*(\d+)Hz', dest['voltage'])
    voltage = int(match[1]) if match else None
    if voltage == origin['voltage']:
        fit = 'compatible'  # Nominal voltage only; device frequency/rating is not known.
    elif voltage and (voltage < 160) != (origin['voltage'] < 160):
        fit = 'voltage_mismatch'
    else:
        fit = 'check_label'
    return dict(pin_fit=pin, electrical_fit=fit)
