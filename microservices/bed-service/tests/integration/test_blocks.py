import logging
from collections.abc import Callable
from threading import Barrier
from typing import Any
from uuid import uuid4

import pytest
from conftest import run_migrations
from fastapi.testclient import TestClient
from sqlalchemy import Engine, func, insert, select, update
from sqlalchemy.exc import DBAPIError
from support import BED, NOW, admit, ask_for_bed, block, together, unblock

from bed_service.modules.audit.application.audit_log import DEMO_BED_MANAGER
from bed_service.modules.audit.domain.audit_event import AuditEvent
from bed_service.modules.audit.infrastructure.audit_log import SqlAuditLog
from bed_service.modules.audit.infrastructure.tables import audit_events
from bed_service.modules.beds.application.block_bed import block_bed, unblock_bed
from bed_service.modules.beds.domain.bed_block import BedBlock, BlockReason, BlockRefusedError
from bed_service.modules.beds.domain.layout import BedState
from bed_service.modules.beds.infrastructure.bed_store import SqlBedStore
from bed_service.modules.beds.infrastructure.block_store import SqlBlockStore
from bed_service.modules.beds.infrastructure.reservation_store import SqlReservationStore
from bed_service.modules.beds.infrastructure.tables import bed_blocks, beds
from bed_service.modules.housekeeping.infrastructure.cleaning_store import SqlCleaningStore
from bed_service.modules.housekeeping.infrastructure.tables import cleaning_tasks

pytestmark = pytest.mark.integration

MAINTENANCE = BedBlock(BlockReason.MAINTENANCE)
CANNOT_BLOCK = {
    BedState.OCCUPIED: "bed_occupied",
    BedState.BLOCKED: "already_blocked",
}
# A bed is never saved as reserved: test_reservations.py covers that one.
SAVED_STATES = [state for state in BedState if state is not BedState.RESERVED]


def set_state(database: Engine, state: BedState) -> None:
    with database.begin() as connection:
        connection.execute(update(beds).where(beds.c.id == BED).values(state=state))


def saved(database: Engine) -> tuple[str, int, int, list[str]]:
    """State of the bed, open blocks, all blocks and the audit actions."""
    with database.connect() as connection:
        state = connection.scalar(select(beds.c.state).where(beds.c.id == BED))
        assert state is not None
        started, ended = connection.execute(
            select(func.count(), func.count(bed_blocks.c.ended_at))
        ).one()
        actions = connection.scalars(select(audit_events.c.action).order_by(audit_events.c.id))
        return state.value, started - ended, started, [action.value for action in actions]


def test_blocking_and_unblocking_send_the_bed_to_cleaning(
    api: TestClient, database: Engine
) -> None:
    code, body = block(api, note=" Troca da grade lateral ")

    assert code == 201, body
    assert saved(database) == ("blocked", 1, 1, ["bed_blocked"])
    current = api.get(f"/beds/{BED}/block").json()
    assert current.pop("started_at")
    assert current == {
        "id": body["id"],
        "reason": "maintenance",
        "note": "Troca da grade lateral",
    }
    assert admit(api, BED, ask_for_bed(database))[1]["detail"] == "bed_not_available"

    assert unblock(api) == (200, {"id": body["id"]})

    assert saved(database) == ("awaiting_cleaning", 0, 1, ["bed_blocked", "bed_unblocked"])
    assert api.get(f"/beds/{BED}/block").status_code == 404
    assert admit(api, BED, ask_for_bed(database))[1]["detail"] == "bed_not_available"
    with database.connect() as connection:
        events = connection.execute(select(audit_events).order_by(audit_events.c.id)).all()
        task_id = connection.scalar(select(cleaning_tasks.c.id))
    assert [(e.actor_role, e.bed_id, e.admission_id, e.details) for e in events] == [
        (
            "bed_manager",
            BED,
            None,
            {
                "block_id": body["id"],
                "reason": "maintenance",
                "note": "Troca da grade lateral",
            },
        ),
        ("bed_manager", BED, None, {"block_id": body["id"], "cleaning_task_id": str(task_id)}),
    ]


@pytest.mark.parametrize("state", SAVED_STATES)
def test_an_occupied_bed_is_never_blocked(
    api: TestClient, database: Engine, state: BedState
) -> None:
    set_state(database, state)

    code, body = block(api)

    if state in CANNOT_BLOCK:
        assert (code, body) == (409, {"detail": CANNOT_BLOCK[state]})
        assert saved(database) == (state.value, 0, 0, [])
    else:
        assert code == 201
        assert saved(database) == ("blocked", 1, 1, ["bed_blocked"])


def test_a_bed_with_a_patient_is_never_blocked(api: TestClient, database: Engine) -> None:
    assert admit(api, BED, ask_for_bed(database))[0] == 201

    assert block(api) == (409, {"detail": "bed_occupied"})

    assert saved(database) == ("occupied", 0, 0, ["patient_admitted"])


@pytest.mark.parametrize("state", [s for s in SAVED_STATES if s is not BedState.BLOCKED])
def test_only_a_blocked_bed_is_unblocked(
    api: TestClient, database: Engine, state: BedState
) -> None:
    set_state(database, state)

    assert unblock(api) == (409, {"detail": "not_blocked"})

    assert saved(database) == (state.value, 0, 0, [])


def test_the_reason_other_needs_a_note(api: TestClient, database: Engine) -> None:
    assert block(api, reason="other") == (409, {"detail": "note_required"})
    assert block(api, reason="other", note="  ") == (409, {"detail": "note_required"})
    assert block(api, reason="unknown")[0] == 422
    assert block(api, note="x" * 501)[0] == 422
    assert block(api, note="a\x00b")[0] == 422
    assert saved(database) == ("available", 0, 0, [])
    assert block(api, reason="other", note="Obra ao lado")[0] == 201


def test_a_bed_that_does_not_exist_is_not_found(api: TestClient) -> None:
    missing = (404, {"detail": "not_found"})

    assert block(api, uuid4()) == missing
    assert unblock(api, uuid4()) == missing
    assert api.get(f"/beds/{uuid4()}/block").status_code == 404


def test_blocking_and_admitting_at_the_same_time_have_one_winner(
    api: TestClient, database: Engine
) -> None:
    requests = [ask_for_bed(database) for _ in range(10)]
    attempts: list[Callable[[], tuple[int, Any]]] = [
        *[lambda r=r: admit(api, BED, r) for r in requests],
        *[lambda: block(api)] * 10,
    ]

    results = together(attempts)

    assert sorted(code for code, _ in results) == [201] + [409] * 19
    admitted = any(code == 201 for code, _ in results[:10])
    assert saved(database) == (
        ("occupied", 0, 0, ["patient_admitted"]) if admitted else ("blocked", 1, 1, ["bed_blocked"])
    )


class NoLockBedStore(SqlBedStore):
    """What happens if somebody forgets the lock: only the unique index is left."""

    lock = SqlBedStore.find


@pytest.mark.parametrize("bed_store", [SqlBedStore, NoLockBedStore])
def test_many_blocks_at_the_same_time_make_one(
    database: Engine, bed_store: type[SqlBedStore]
) -> None:
    read_together = Barrier(20)

    def attempt() -> str:
        try:
            with database.begin() as connection:
                store = bed_store(connection)
                if bed_store is NoLockBedStore:
                    # Everybody sees the bed available before anybody writes.
                    store.find(BED)
                    read_together.wait(timeout=30)
                block_bed(
                    BED,
                    MAINTENANCE,
                    DEMO_BED_MANAGER,
                    NOW,
                    store,
                    SqlBlockStore(connection),
                    SqlCleaningStore(connection),
                    SqlReservationStore(connection),
                    SqlAuditLog(connection),
                )
        except BlockRefusedError as error:
            return error.refusal.value
        return "blocked"

    assert sorted(together([attempt] * 20)) == ["already_blocked"] * 19 + ["blocked"]
    assert saved(database) == ("blocked", 1, 1, ["bed_blocked"])


def test_many_unblocks_at_the_same_time_make_one(api: TestClient, database: Engine) -> None:
    block(api)

    results = together([lambda: unblock(api)] * 20)

    assert sorted(code for code, _ in results) == [200] + [409] * 19
    assert saved(database) == ("awaiting_cleaning", 0, 1, ["bed_blocked", "bed_unblocked"])


class BrokenAuditLog:
    def record(self, event: AuditEvent) -> None:
        raise RuntimeError("audit is down")


def test_without_the_audit_event_nothing_changes(api: TestClient, database: Engine) -> None:
    def block_without_audit() -> None:
        with database.begin() as connection:
            block_bed(
                BED,
                MAINTENANCE,
                DEMO_BED_MANAGER,
                NOW,
                SqlBedStore(connection),
                SqlBlockStore(connection),
                SqlCleaningStore(connection),
                SqlReservationStore(connection),
                BrokenAuditLog(),
            )

    def unblock_without_audit() -> None:
        with database.begin() as connection:
            unblock_bed(
                BED,
                DEMO_BED_MANAGER,
                NOW,
                SqlBedStore(connection),
                SqlBlockStore(connection),
                SqlCleaningStore(connection),
                BrokenAuditLog(),
            )

    with pytest.raises(RuntimeError, match="audit is down"):
        block_without_audit()
    assert saved(database) == ("available", 0, 0, [])

    block(api)
    with pytest.raises(RuntimeError, match="audit is down"):
        unblock_without_audit()
    assert saved(database) == ("blocked", 1, 1, ["bed_blocked"])


def test_the_note_never_reaches_the_logs(api: TestClient, caplog: pytest.LogCaptureFixture) -> None:
    caplog.set_level(logging.DEBUG)

    block(api, note="Texto que ninguém pode ver no log")
    block(api, note="Texto que ninguém pode ver no log")

    assert "ninguém" not in caplog.text


def test_only_events_without_a_patient_may_have_no_admission(database: Engine) -> None:
    event = insert(audit_events).values(
        id=uuid4(),
        occurred_at=NOW,
        actor_name="x",
        actor_role="bed_manager",
        action="patient_admitted",
        bed_id=BED,
        details={},
    )

    with (
        pytest.raises(DBAPIError, match="ck_audit_events_admission_known"),
        database.begin() as connection,
    ):
        connection.execute(event)


def test_the_migration_is_not_undone_after_a_block(
    api: TestClient, engine: Engine, database: Engine
) -> None:
    """Audit events are never deleted, so going back fails and leaves everything as it was."""
    block(api)

    with pytest.raises(DBAPIError):
        run_migrations(engine, "base")

    assert saved(database) == ("blocked", 1, 1, ["bed_blocked"])
