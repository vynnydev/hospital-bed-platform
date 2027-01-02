from collections import Counter
from datetime import UTC, datetime

from bed_service.modules.admissions.application.example_patients import build_example_patients
from bed_service.modules.beds.application.example_hospital import build_example_hospital

NOW = datetime(2027, 1, 4, 12, tzinfo=UTC)
PATIENTS = build_example_patients(build_example_hospital(), NOW)


def test_a_known_patient_does_not_change_between_versions() -> None:
    first = PATIENTS[0].request

    assert (first.patient.name, str(first.id)) == (
        "Ana Exemplo",
        "4afbdf9e-9e9e-5ffb-a91a-5f2789342d48",
    )


def test_no_bed_is_used_twice() -> None:
    beds = Counter(example.bed_id for example in PATIENTS if example.bed_id)

    assert max(beds.values()) == 1


def test_who_left_followed_the_order_of_the_hospital() -> None:
    departures = [example.departure for example in PATIENTS if example.departure]

    assert len(departures) == 6
    for departure in departures:
        times = [departure.admitted_at, departure.left_at, *(done.at for done in departure.steps)]
        assert times == sorted(times)
        assert times[-1] < NOW
