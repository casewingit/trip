import asyncio
import sqlite3
from datetime import date, timedelta

import httpx
import pytest

from app import db, sync_service as sync
from app.seed_data import DESTINATION_MAP


def trip(client, slug, origin='KR'):
    response = client.get('/api/trip', params={'to': slug, 'from': origin})
    assert response.status_code == 200
    return response.json()


def collect(fn, handler, *args):
    async def run():
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            return await fn(client, *args)
    return asyncio.run(run())


def test_no_key_or_static_default(api):
    # Even with a previously saved official response, disabling the feed must win.
    db.save_advisory_feed('AE', 'mofa', [{'alarm_lvl': 3, 'region_ty': '전체'}])
    def no_calls(request):
        pytest.fail('no provider requests expected')
    collect(sync.fetch_mofa_advisories, no_calls)
    data = trip(api, 'ae-dubai')
    assert data['advisory']['mofa_state'] == 'not_configured'
    assert data['advisory']['mofa_level'] is None
    assert data['destination']['baseline_safety']['level'] == -1
    review = data['destination']['safety_review']
    assert '전 지역 3단계' in review['summary'] and review['official_sources'] and review['verified_at']
    assert '3단계' not in data['advisory']['mofa_label']
    # The reviewed level stays a dated review fact, separate from the live label.
    assert review['country_level'] == 3 and review['verified_at'] == '2026-12-01'
    assert trip(api, 'my-kotakinabalu')['destination']['safety_review'].get('country_level') is None
    assert '시내 전체' in trip(api, 'my-kotakinabalu')['destination']['safety_review']['summary']


@pytest.mark.parametrize('level, label', [(1,'여행유의'), (2,'여행자제'), (3,'출국권고'), (4,'여행금지')])
def test_same_label_in_city_and_list(api, monkeypatch, level, label):
    monkeypatch.setenv('MOFA_API_KEY', 'fixture')
    db.save_advisory_feed('AE', 'mofa', [{'alarm_lvl': level, 'region_ty': '전체'}])
    db.save_advisory_feed('AE', 'mofa_special', [])
    data = trip(api, 'ae-dubai')
    card = data['advisory']
    item = next(d for d in api.get('/api/bootstrap').json()['destinations'] if d['id'] == 'ae-dubai')
    assert card['mofa_level'] == item['safety_level'] == level
    assert card['mofa_label'] == item['safety_label'] == f'{level}단계 {label}'


def test_mofa_pages_special_and_failed_refresh(api, monkeypatch):
    monkeypatch.setenv('MOFA_API_KEY', 'fixture')
    monkeypatch.setattr(sync, 'DESTINATIONS', [DESTINATION_MAP['my-kotakinabalu']])
    fail = False
    def handler(req):
        assert req.url.params['cond[country_iso_alp2::EQ]'] == 'MY'
        page = int(req.url.params['pageNo'])
        if 'Sptravel' in req.url.path:
            return httpx.Response(200, json={'response': {'header': {'resultCode': '00'}, 'body': {
                'totalCount': 1, 'items': {'item': {'country_iso_alp2': 'MY', 'evacuate_rcmnd_remark': '특별 구역'}}}}})
        if page == 2 and fail:
            return httpx.Response(503)
        row = {'country_iso_alp2': 'MY', 'alarm_lvl': page+1, 'region_ty': '일부', 'remark': ['해안','동부 섬'][page-1]}
        return httpx.Response(200, json={'totalCount': 500, 'matchCount': 2, 'pageNo': page, 'data': [row]})
    collect(sync.fetch_mofa_advisories, handler)
    advisory = trip(api, 'my-kotakinabalu')['advisory']
    assert advisory['mofa_state'] == 'regional' and advisory['mofa_level'] is None
    assert len(advisory['mofa_special_feed']['records']) == 1
    good = advisory['mofa_feed']
    assert [r['alarm_lvl'] for r in good['records']] == [2, 3]
    fail = True
    collect(sync.fetch_mofa_advisories, handler)
    after = trip(api, 'my-kotakinabalu')['advisory']
    assert after['mofa_state'] == 'unavailable'
    assert after['mofa_feed'] == {**good, 'state': 'unavailable'}


@pytest.mark.parametrize('title', ['Türkiye','Turkey'])
def test_us_rss_alias_and_exclusions(api, title):
    items = ''.join(f'<item><title>{country} - Level 2: Caution</title></item>' for country in [title, 'United States'])
    assert collect(sync.fetch_us_travel_advisories, lambda _: httpx.Response(200, text=f'<rss><channel>{items}</channel></rss>')) == 1
    assert trip(api,'tr-istanbul')['advisory']['us_level'] == 2
    for slug in ['us-newyork', 'gu-guam']:
        assert trip(api,slug)['advisory']['us_state'] == 'not_applicable'


@pytest.mark.parametrize('slug', ['cn-shanghai','ph-cebu','fr-paris','it-rome','ch-interlaken'])
def test_partial_pin_fit_not_blanket_compatibility(api, slug):
    r = trip(api,slug)
    assert r['pin_fit'] == 'partial' and not r['plug_compatible']


@pytest.mark.parametrize('origin', ['US','JP','TW','CA'])
def test_voltage_independent_from_pins_and_origin(api, origin):
    r = trip(api,'ph-cebu',origin)
    assert r['pin_fit'] == 'partial' and r['electrical_fit'] == 'voltage_mismatch'
    assert r['flight_from_origin'] is None
    assert trip(api,'ph-cebu')['flight_from_origin']


@pytest.mark.parametrize('status, body, state', [(200, [], 'confirmed_empty'), (200, [{'date':(date.today()+timedelta(days=30)).isoformat(),'name':'Christmas'}], 'has_events'), (204,None,'unsupported'),(404,None,'unsupported'),(503,None,'unavailable'),(200,{},'unavailable')])
def test_holiday_states(api, monkeypatch, status, body, state):
    monkeypatch.setattr(sync,'DESTINATIONS',[DESTINATION_MAP['my-kotakinabalu']])
    collect(sync.fetch_public_holidays,lambda _: httpx.Response(status,json=body), asyncio.Semaphore(1))
    r = trip(api,'my-kotakinabalu')
    assert r['holidays_state'] == state
    assert isinstance(r['holidays'],list) and bool(r['holidays']) == (state == 'has_events')


def test_legacy_empty_db_migration(tmp_path, monkeypatch):
    path = tmp_path/'legacy.db'
    monkeypatch.setattr(db,'DB_PATH',path)
    monkeypatch.setattr(db,'DATA_DIR',tmp_path)
    with sqlite3.connect(path) as conn:
        conn.execute('CREATE TABLE public_holidays(country_code TEXT PRIMARY KEY,fetched_at TEXT,holidays_json TEXT)')
        conn.execute("INSERT INTO public_holidays VALUES('MY','2025-01-01','[]')")
    db.init_db()
    db.init_db()
    assert db.get_holidays('MY')['state'] == 'unavailable'


@pytest.mark.parametrize('code, terms', {
    'TW':['TWAC','7일'], 'TH':['TDAC','무료','포함 3일'], 'CN':['2028-12-31','30일','전자 입국신고서'],
    'ID':['All Indonesia','500,000','150,000'], 'US':['ESTA','40.62'], 'GU':['G-CNMI','45일'],
    'GB':['GBP 20','airside'], 'AU':['AUD 20'], 'CA':['CAD 7','육로'], 'NZ':['117','123','면제'],
    **dict.fromkeys(['FR','IT','ES','CH','CZ','DE'],['EES','ETIAS','미시행']),
}.items())
def test_entry_data(api,code,terms):
    for dest in DESTINATION_MAP.values():
        if dest['country_code'] != code:
            continue
        d = trip(api,dest['id'])['destination']
        fact = d['entry_requirements']
        assert all(t in d['visa_summary'] for t in terms)
        assert fact['verified_at'] and d['entry_link_url'] == fact['official_sources'][0]
        assert all(u.startswith('https://') for u in fact['official_sources'])
        assert 'niaspeedy' not in str(d) and '전자세관신고서(ECD)' not in str(d)
    if code == 'CN':
        assert 'CCC' in str(DESTINATION_MAP['cn-shanghai']['safety_notes'])


def test_40_city_contract(api):
    expected = '''jp-tokyo jp-osaka jp-fukuoka jp-sapporo jp-okinawa tw-taipei hk-hongkong cn-shanghai cn-beijing
        vn-danang vn-nhatrang vn-phuquoc vn-hanoi vn-hochiminh th-bangkok th-chiangmai th-phuket sg-singapore ph-cebu
        id-bali my-kotakinabalu my-kualalumpur fr-paris gb-london it-rome es-barcelona ch-interlaken cz-prague
        de-frankfurt tr-istanbul us-newyork us-la us-hawaii gu-guam ca-vancouver au-sydney au-melbourne
        nz-auckland ae-dubai kr-seoul'''.split()
    compact = api.get('/api/bootstrap').json()['destinations']
    assert len(compact) == 40 and {d['id'] for d in compact} == set(expected)
    for slug in expected:
        data = trip(api,slug)
        dest = data['destination']
        assert dest['id'] == slug and dest['visa_summary'] and isinstance(data['holidays'],list)
        assert 'verified_at' in dest['entry_requirements'] and 'official_sources' in dest['entry_requirements']
        assert data['advisory']['mofa_state'] == 'not_configured'


def test_special_feed_error_is_not_all_clear(api, monkeypatch):
    monkeypatch.setenv('MOFA_API_KEY', 'fixture')
    db.save_advisory_feed('AE', 'mofa', [{'region_ty': '전체', 'alarm_lvl': 1}])
    db.save_advisory_feed('AE', 'mofa_special', [{'evacuate_rcmnd_remark': '동부'}])
    assert trip(api,'ae-dubai')['advisory']['mofa_state'] == 'regional'
    db.save_advisory_feed('AE', 'mofa_special', None)
    card = trip(api,'ae-dubai')['advisory']
    assert card['mofa_level'] is None and card['mofa_special_feed']['records']


def test_equal_pins_not_electrical_guarantee(api):
    data = trip(api,'tw-taipei','US')  # same pins, different nominal voltages
    assert data['pin_fit'] == 'compatible' and data['electrical_fit'] == 'check_label'
    data = trip(api,'gb-london','KR')
    assert data['pin_fit'] == 'adapter_needed'
