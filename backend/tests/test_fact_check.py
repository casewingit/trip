"""Facts re-verified against official MOFA mission pages on 2026-11-30."""
import pytest

from app.seed_data import DESTINATION_MAP

MISSION_PHONES = {
    # overseas.mofa.go.kr/vn-hochiminh-ko: 대표번호 +84-(0)28-3822-5757 (나트랑, 푸꾸옥 관할)
    "vn-nhatrang": "+84-28-3822-5757",
    "vn-phuquoc": "+84-28-3822-5757",
    # overseas.mofa.go.kr/vn-danang-ko: 대표번호 +84-23-6356-6100~6104
    "vn-danang": "+84-236-356-6100",
    # overseas.mofa.go.kr/id-bali-ko: 발리 분관 대표 +62-361-9588-040
    "id-bali": "+62-361-9588-040",
    # overseas.mofa.go.kr/ae-dubai-ko, es-barcelona-ko footers
    "ae-dubai": "+971-4-344-9200",
    "es-barcelona": "+34-93-487-3153",
    "ph-cebu": "+63-32-231-1516",
}


@pytest.mark.parametrize("dest_id, phone", MISSION_PHONES.items())
def test_mission_phone_matches_official_page(dest_id, phone):
    assert DESTINATION_MAP[dest_id]["emergency"]["embassy"] == phone


@pytest.mark.parametrize("dest_id", ["vn-danang", "vn-nhatrang", "vn-phuquoc"])
def test_vietnam_pre_arrival_declaration_and_vape_ban(dest_id):
    d = DESTINATION_MAP[dest_id]
    assert "사전입국신고(PAI)" in d["visa_summary"] and "72시간" in d["visa_summary"]
    assert d["entry_link_url"] == "https://prearrival.immigration.gov.vn/"
    assert d["entry_requirements"]["verified_at"] == "2026-11-30"
    assert any("전자담배" in note for note in d["safety_notes"])


def test_china_visa_free_extension_marked_unannounced():
    summary = DESTINATION_MAP["cn-shanghai"]["visa_summary"]
    assert "2026-12-31" in summary and "발표되지 않았" in summary


def test_nz_declaration_not_overstated():
    notes = " ".join(DESTINATION_MAP["nz-auckland"]["safety_notes"])
    assert "NZTD" in notes and "예외적으로" in notes
