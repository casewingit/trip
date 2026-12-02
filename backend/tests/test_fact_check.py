"""Facts re-verified against official MOFA mission pages on 2026-11-30."""
import pytest

from app.seed_data import DESTINATION_MAP

MISSION_PHONES = {
    # overseas.mofa.go.kr/vn-hochiminh-ko: 대표번호 +84-(0)28-3822-5757 (나트랑, 푸꾸옥 관할)
    "vn-nhatrang": "+84-28-3822-5757",
    "vn-phuquoc": "+84-28-3822-5757",
    "vn-hochiminh": "+84-28-3822-5757",
    # overseas.mofa.go.kr/vn-ko: 대표번호 +84-24-3831-5111
    "vn-hanoi": "+84-24-3831-5111",
    # overseas.mofa.go.kr/vn-danang-ko: 대표번호 +84-23-6356-6100~6104
    "vn-danang": "+84-236-356-6100",
    # overseas.mofa.go.kr/id-bali-ko: 발리 분관 대표 +62-361-9588-040
    "id-bali": "+62-361-9588-040",
    # overseas.mofa.go.kr/ae-dubai-ko, es-barcelona-ko footers
    "ae-dubai": "+971-4-344-9200",
    "es-barcelona": "+34-93-487-3153",
    "ph-cebu": "+63-32-231-1516",
    # 대표전화 on each mission's overseas.mofa.go.kr index page (2026-11-30)
    "jp-tokyo": "+81-3-3455-2601",  # 영사(근무시간)
    "jp-osaka": "+81-6-4256-2345",
    "jp-fukuoka": "+81-92-771-0461",
    "jp-okinawa": "+81-92-771-0461",  # 주후쿠오카총영사관 관할
    "jp-sapporo": "+81-11-218-0288",
    "tw-taipei": "+886-2-2758-8320",
    "hk-hongkong": "+852-2529-4141",
    "cn-shanghai": "+86-21-6295-5000",
    "cn-beijing": "+86-10-8531-0700",
    "th-bangkok": "+66-2-481-6000",
    "th-chiangmai": "+66-2-481-6000",
    "th-phuket": "+66-2-481-6000",
    "sg-singapore": "+65-6256-1188",
    "my-kotakinabalu": "+60-3-4251-2336",
    "my-kualalumpur": "+60-3-4251-2336",
    "fr-paris": "+33-1-4753-0101",
    "gb-london": "+44-20-7227-5500",
    "it-rome": "+39-06-420-4021",
    "ch-interlaken": "+41-31-356-2444",
    "cz-prague": "+420-234-090-411",
    "de-frankfurt": "+49-69-9567-520",
    "tr-istanbul": "+90-212-368-8368",
    "us-newyork": "+1-646-674-6000",
    "us-la": "+1-213-385-9300",
    "us-hawaii": "+1-808-595-6109",
    "gu-guam": "+1-671-647-6488",
    "ca-vancouver": "+1-604-681-9581",
    "au-sydney": "+61-2-9210-0200",
    "au-melbourne": "+61-3-9533-3800",
    "nz-auckland": "+64-9-379-0818",
}


@pytest.mark.parametrize("dest_id, phone", MISSION_PHONES.items())
def test_mission_phone_matches_official_page(dest_id, phone):
    assert DESTINATION_MAP[dest_id]["emergency"]["embassy"] == phone


@pytest.mark.parametrize("dest_id", ["vn-danang", "vn-nhatrang", "vn-phuquoc", "vn-hanoi", "vn-hochiminh"])
def test_vietnam_pre_arrival_declaration_and_vape_ban(dest_id):
    d = DESTINATION_MAP[dest_id]
    assert "사전입국신고(PAI)" in d["visa_summary"] and "72시간" in d["visa_summary"]
    assert d["entry_link_url"] == "https://prearrival.immigration.gov.vn/"
    assert d["entry_requirements"]["verified_at"] == "2026-11-30"
    assert any("전자담배" in note for note in d["safety_notes"])


def test_china_visa_free_extended_to_2028():
    d = DESTINATION_MAP["cn-shanghai"]
    summary = d["visa_summary"]
    assert "2028-12-31" in summary and "30일" in summary
    assert d["entry_requirements"]["verified_at"] == "2026-12-01"
    sources = d["entry_requirements"]["official_sources"]
    assert "https://www.mfa.gov.cn/wjbzwfwpt/kzx/tzgg/202612/t20261201_12070696.html" in sources
    assert "https://kr.china-embassy.gov.cn/yhjl/202612/t20261201_12070827.htm" in sources


def test_nz_declaration_not_overstated():
    notes = " ".join(DESTINATION_MAP["nz-auckland"]["safety_notes"])
    assert "NZTD" in notes and "예외적으로" in notes
