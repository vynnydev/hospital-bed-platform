# Hospital Bed Platform

[![CI](https://github.com/vynnydev/hospital-bed-platform/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/vynnydev/hospital-bed-platform/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Hospital bed management: which beds are free, which are stuck, and who has to act next.

A bed is not free the moment a patient leaves. It still has to be cleaned, checked and released, and each step belongs to a different team. This project follows a bed through that whole cycle and shows where the time goes.

> **Status: work in progress.** The foundation is running: services, gateway, web app and CI. The bed features are designed and come next. The screens below are prototypes with simulated data.

![Bed map prototype: rooms on both sides of a corridor, each bed with its state](docs/images/bed-map.png)

<details>
<summary>More prototypes</summary>

**Hospitals:** every window is a bed, and each floor opens

![Hospitals prototype: isometric building with one floor open](docs/images/hospitals.png)

**Dashboard:** the stage with the longest delay comes first

![Dashboard prototype: time spent in each stage between discharge and a free bed](docs/images/dashboard.png)

**Bed details:** current state, next action and history

![Bed details prototype: state cycle, actions and history](docs/images/bed-details.png)

</details>

## The bed cycle

`available` → `reserved` → `occupied` → `awaiting cleaning` → `cleaning` → `awaiting release` → `available`

A reservation is optional, and a bed can also be `blocked`, for example for maintenance. The rules are in [bed-states.md](docs/domain/bed-states.md), and the flows are drawn in BPMN: [normal cycle](docs/diagrams/bpmn/bed-cycle.png), [problems](docs/diagrams/bpmn/bed-cycle-problems.png) and [transfer](docs/diagrams/bpmn/bed-transfer.png).

**Main goal of phase 1:** 50 simultaneous requests for the same bed must end in exactly one admission, proven by a test.

## Architecture

What runs today:

```mermaid
flowchart LR
  browser([Browser]) --> web[web<br/>React]
  web -- GraphQL --> gateway[gateway<br/>TypeScript]
  gateway -- REST --> beds[bed-service<br/>FastAPI]
  beds --> db[(PostgreSQL)]
```

- **The web app knows only the gateway.** The gateway joins and translates data. It has no database and no business rules.
- **Beds, admissions and transfers stay in one service**, because they change in the same transaction. That is what will keep two patients out of the same bed.
- **A new service appears only with a real feature and its own data.**

Every planned service is in the [architecture diagram](docs/diagrams/architecture/services.png). The reasons and trade-offs are in the decision records: [service boundaries](docs/adr/0001-gateway-and-services.md) and [GraphQL gateway](docs/adr/0002-graphql-gateway.md).

## Tech stack

| Part | Technology |
|---|---|
| Web | React 19, TypeScript, Vite, Tailwind CSS |
| Gateway | Node.js 24, TypeScript, GraphQL Yoga |
| Bed service | Python 3.14, FastAPI, SQLAlchemy, Alembic |
| Database | PostgreSQL 18 |
| Quality | Vitest, Node test runner, pytest, ESLint, Ruff, mypy, GitHub Actions |

## Run it locally

You need Docker, [uv](https://docs.astral.sh/uv/) and Node.js 24.

```bash
git clone https://github.com/vynnydev/hospital-bed-platform.git
cd hospital-bed-platform
nvm use
./scripts/dev.sh
```

The script creates `.env` from the example, installs what is missing and starts everything. Open <http://localhost:5173>. `Ctrl+C` stops it all and keeps the data.

| Part | Address |
|---|---|
| Web app | <http://localhost:5173> |
| GraphQL editor | <http://127.0.0.1:8000/api/graphql> |
| Bed service API docs | <http://127.0.0.1:8001/docs> |

To open the prototypes:

```bash
python3 -m http.server 5500 --bind 127.0.0.1 --directory docs/prototypes
```

Then visit <http://localhost:5500/bed-map.html>.

## Tests

```bash
uv run --directory apps/bed-service pytest -m "not integration"
npm --prefix apps/gateway test
npm --prefix apps/web test
```

The integration test needs the database running. All the checks and common problems are in the [runbook](docs/runbooks/run-locally.md) (in Portuguese).

## Project structure

```
apps/
  gateway/       GraphQL, the only entry point of the web app
  bed-service/   beds, admissions and transfers
  web/           user interface
docs/            plans, domain rules, decisions, diagrams and prototypes (in Portuguese)
infra/           local PostgreSQL
scripts/         dev.sh, which runs everything
```

## Roadmap

- [x] Domain rules, diagrams and prototypes
- [x] Foundation: gateway, bed service, web app and CI
- [ ] **Phase 1, beds:** registry, map, admission, discharge, cleaning, transfer and history
- [ ] **Phase 2, operation:** login, alerts, live updates and indicators
- [ ] **Phase 3, management AI:** read-only assistant and occupancy forecast, kept only if it beats a simple average
- [ ] **Phase 4, cloud:** AWS with Terraform, tested locally first

## Limits

- All data is synthetic. No real patient, professional or hospital.
- It does not suggest medicines, diagnoses or treatments.
- The bed rules are project assumptions until a nursing professional validates them.
- It is for local use only. There is no login yet, so do not expose it to the internet.

## License

[MIT](LICENSE). The fonts keep their own license, the SIL Open Font License.
