# Hospital Bed Platform

**English** | [Português](README.pt-BR.md)

![React 19](https://img.shields.io/badge/React-19-20232A?logo=react&logoColor=white)
![Module Federation](https://img.shields.io/badge/Module_Federation-microfrontends-5B21B6)
![TypeScript 6](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)
![Vite 8](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)
![Tailwind CSS 4](https://img.shields.io/badge/Tailwind_CSS-4-0F172A?logo=tailwindcss&logoColor=white)
![Node.js 24](https://img.shields.io/badge/Node.js-24-2B5F2B?logo=nodedotjs&logoColor=white)
![GraphQL Yoga 6](https://img.shields.io/badge/GraphQL-Yoga_6-B0107F?logo=graphql&logoColor=white)
![OpenAPI](https://img.shields.io/badge/OpenAPI-Swagger_%7C_ReDoc-3F6212?logo=openapiinitiative&logoColor=white)
![Python 3.14](https://img.shields.io/badge/Python-3.14-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-REST-00796B?logo=fastapi&logoColor=white)
![SQLAlchemy 2](https://img.shields.io/badge/SQLAlchemy-2-9A1B1E?logo=sqlalchemy&logoColor=white)
![Alembic](https://img.shields.io/badge/Alembic-migrations-6B4F1D)
![Pydantic 2](https://img.shields.io/badge/Pydantic-2-B0154F?logo=pydantic&logoColor=white)
![PostgreSQL 18](https://img.shields.io/badge/PostgreSQL-18-336791?logo=postgresql&logoColor=white)
![Playwright](https://img.shields.io/badge/Playwright-E2E-1E7A34)
![Vitest 5](https://img.shields.io/badge/Vitest-5-4D6B12?logo=vitest&logoColor=white)
![Testing Library](https://img.shields.io/badge/Testing_Library-React-B32D2A?logo=testinglibrary&logoColor=white)
![pytest](https://img.shields.io/badge/pytest-Python-0A6E9E?logo=pytest&logoColor=white)
![Ruff](https://img.shields.io/badge/Ruff-lint-5B3A8E?logo=ruff&logoColor=white)
![mypy](https://img.shields.io/badge/mypy-strict-1F5082)
![ESLint 10](https://img.shields.io/badge/ESLint-10-4B32C3?logo=eslint&logoColor=white)
![Docker Compose](https://img.shields.io/badge/Docker-Compose-1D63ED?logo=docker&logoColor=white)
![uv](https://img.shields.io/badge/uv-Python_packages-7A1FA2?logo=uv&logoColor=white)
![Terraform](https://img.shields.io/badge/Terraform-IaC-6D3FC0?logo=terraform&logoColor=white)
![GitHub Actions](https://img.shields.io/badge/GitHub_Actions-CI-24292F?logo=githubactions&logoColor=white)
![CodeQL](https://img.shields.io/badge/CodeQL-security-24292F?logo=github&logoColor=white)
![SonarQube Cloud](https://img.shields.io/badge/SonarQube_Cloud-code_quality-0F5E9C?logo=sonarqubecloud&logoColor=white)
![Dependabot](https://img.shields.io/badge/Dependabot-updates-0B5CAD?logo=dependabot&logoColor=white)

[![CI](https://github.com/vynnydev/hospital-bed-platform/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/vynnydev/hospital-bed-platform/actions/workflows/ci.yml)
[![Latest version](https://img.shields.io/github/v/release/vynnydev/hospital-bed-platform?label=version)](https://github.com/vynnydev/hospital-bed-platform/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

## Contents

- [Overview](#overview)
- [Screens](#screens)
- [Bed cycle](#bed-cycle)
- [Architecture](#architecture)
- [Getting started](#getting-started)
- [Tests](#tests)
- [Project structure](#project-structure)
- [Roadmap](#roadmap)
- [Limits](#limits)
- [License](#license)

## Overview

Hospital bed management: which beds are free, which are stuck, and who has to act next.

A bed is not free the moment a patient leaves. It still has to be cleaned, checked and released, and each step belongs to a different team. This project follows a bed through that whole cycle and shows where the time goes.

![Hospitals prototype: isometric building with one floor open, each block is a bed](docs/images/hospitals.png)

> **Status: work in progress.** The foundation runs: services, gateway, web app and CI. The bed map already shows data from the database. From the map, a fictional patient can be admitted to a free bed, a clean bed is checked and released, and an empty bed can be blocked. The cleaning page starts and finishes the cleaning of beds. The services also reserve beds, record discharges and departures, and move a patient to another bed of the same hospital. The screens for that come next.

## Screens

These are prototypes with simulated data, made to approve each screen before writing the product code. The interface is in Portuguese. The screen that already works is in [Getting started](#getting-started).

### Bed map

Rooms on both sides of a corridor, as on the real floor. Occupied beds stay quiet, and the ones that need action stand out. Choosing a bed opens a card with the actions of its state: admit, block, record the discharge and the departure, or release it after cleaning. Each action asks for confirmation.

![Bed map prototype: rooms along a corridor, each bed with its state](docs/images/bed-map.png)

Dark is the default, and one click changes to the light theme. The choice is kept in the browser.

![The same bed map in the light theme](docs/images/bed-map-light.png)

### Compact map

The whole hospital on one screen, with how long each bed has been in its current state.

![All the beds of the hospital together, by floor and department](docs/images/bed-map-compact.png)

**Voltar no tempo** ("go back in time") shows how the beds were on another day and time. It is read-only: nothing can be changed in the past.

![The compact map at a moment in the past, with the day and time controls](docs/images/bed-map-past.png)

### Floor and room in 3D

A switch changes between the floor plan and 3D. The plan is the fastest to read, and 3D helps people find their way. Both show the same beds.

![The floor in 3D, seen from the front: areas, corridors and beds with the state of each bed](docs/images/ward-3d.png)

A room number opens the inside of the room, with the objects registered in it. The registry is simulated.

![Inside a room in 3D, next to the list of objects](docs/images/room-3d.png)

### Bed details

The current state, the actions each role can take and the history of who did what.

![Bed details prototype: state cycle, actions and history](docs/images/bed-details.png)

### Admit a patient

Requests are listed by waiting time, with alerts for the sex of the room and for the specialty. Going ahead with an alert requires a reason, and a person always decides.

![Admission window over the map: requests by waiting time, some with an alert](docs/images/admission.png)

### Cleaning

Made for phones, with large buttons. The wait counts from the moment the patient left. A rejected cleaning shows the reason and does not go to the end of the queue.

![Cleaning queue: beds being cleaned on the left and beds waiting on the right](docs/images/cleaning.png)

### Transfers

Nursing asks, and the bed manager picks the new bed, starts the move and completes it. The new bed stays reserved until then.

![Transfers in three columns: waiting for approval, approved and on the way](docs/images/transfers.png)

### Movements of the day

The arrivals, departures and transfers expected today, by department. The screen only shows what is already requested or scheduled: it does not predict how the day will end.

![Table by department and three lists: arrivals, departures and transfers](docs/images/movements.png)

### Bed history

What changed, when, why and who did it, with filters by bed, type of change and person. It does not show the name of the patient.

![History in one card per day, with the reason and the person behind each change](docs/images/history.png)

### Dashboard

Six numbers show how the hospital is, such as occupancy and free beds. Below them, the stage furthest over its goal comes first, from discharge to a free bed.

![Dashboard prototype: six numbers by area and the time spent in each stage](docs/images/dashboard.png)

### Sign-in and guide

The sign-in is simulated: pick a demo account and use any password. On first use, a guide introduces the screen.

![Sign-in page with the banner on the left and the form on the right](docs/images/login.png)

### Public health queues

Only public hospitals have these queues, including the ones managed by a private organization. When someone cannot attend, the slot is offered to the next person and the screen explains why. Citizens can follow their own position. The problems and sources (Brazilian public health system, SUS) are in [public-health.md](docs/plans/public-health.md) (in Portuguese).

![The line in 3D, the slots of the week and the explained order](docs/images/queue.png)

### Telemedicine

The patient agrees before entering and can ask for a visit in person at any time. The doctor writes and signs the record. The call is simulated, and the camera image never leaves the computer. Rules and sources are in [telemedicine.md](docs/plans/telemedicine.md) (in Portuguese).

![Video room with the doctor, measures, calendar and next visits](docs/images/telemedicine.png)

### City and AIDA

The city shows the hospitals and clinics of the network, with search and sector settings. The trip takes the camera from one sector to the next.

![The city in 3D, with each unit in the colour of its situation](docs/images/city.png)

![The trip through the sectors, stopped at the ICU](docs/images/trip.png)

AIDA opens from the sphere in the corner. In the prototype it answers by rules, with no AI behind it. Every planned screen is listed in [screens.md](docs/plans/screens.md) (in Portuguese).

![The AIDA window, with suggestions and a text field](docs/images/aida.png)

### Clinic

A look at the future: each room opens a module, such as exams, prescriptions, WhatsApp and finance. Everything is simulated, and a doctor signs whatever concerns health. The order is in [clinic-vision.md](docs/plans/clinic-vision.md), and the money rules are in [finance.md](docs/plans/finance.md) (both in Portuguese): cost and payment method never decide care.

![The clinic in 3D, with one room for each module](docs/images/clinic-3d.png)

## Bed cycle

`available` → `reserved` → `occupied` → `awaiting cleaning` → `cleaning` → `awaiting release` → `available`

![BPMN diagram, in Portuguese: from the bed request to a free bed again](docs/diagrams/bpmn/bed-cycle.png)

- A reservation is optional, and a bed can also be `blocked`, for example for maintenance.
- Other flows: [problems](docs/diagrams/bpmn/bed-cycle-problems.png) and [transfer](docs/diagrams/bpmn/bed-transfer.png).
- Planned flows: [discharge with pending items](docs/diagrams/bpmn/planned-discharge.png), [requests between hospitals](docs/diagrams/bpmn/inter-hospital-request.png), [public queue slots](docs/diagrams/bpmn/sus-queue-offer.png) and the [clinical AI study](docs/diagrams/bpmn/clinical-ai-review.png).
- All the rules are in [bed-states.md](docs/domain/bed-states.md).

**Main goal of phase 1:** 50 simultaneous requests for the same bed must end in exactly one admission, proven by a test. The test already passes, on a real PostgreSQL: [how it works](docs/adr/0005-one-occupancy-guaranteed-by-the-database.md) (in Portuguese).

## Architecture

What runs today:

![Architecture today: web talks GraphQL to the gateway, which talks REST to the bed service, which uses PostgreSQL](docs/diagrams/architecture/current-services.png)

- **The pattern is an [API gateway](https://microservices.io/patterns/apigateway), in the [Backend for Frontend (BFF)](https://learn.microsoft.com/en-us/azure/architecture/patterns/backends-for-frontends) form.** The web app talks to one edge API, made for it, and that API talks to the microservices.
- **The web app knows only the gateway.** The gateway joins and translates data. It has no database and no business rules.
- **Beds, admissions, transfers and cleaning stay in one service**, because they change in the same transaction. That is what keeps two patients out of the same bed.
- **A new service appears only with a real feature and its own data.**

What is planned (solid lines already exist, dashed lines are the future):

![Architecture diagram, in Portuguese: all planned services by phase](docs/diagrams/architecture/services.png)

The web app is split too: the shell opens the page and loads each app, published on its own ([diagram](docs/diagrams/architecture/microfrontends.png), in Portuguese).

Reasons and trade-offs: [service boundaries](docs/adr/0001-gateway-and-services.md), [GraphQL gateway](docs/adr/0002-graphql-gateway.md), [microfrontends](docs/adr/0012-microfrontends.md) and [web hosting](docs/adr/0011-web-hosting.md). All the drawings are in the [diagram index](docs/diagrams/README.md) (in Portuguese).

## Getting started

You need Docker, [uv](https://docs.astral.sh/uv/) and Node.js 24.

```bash
git clone https://github.com/vynnydev/hospital-bed-platform.git
cd hospital-bed-platform
nvm use
./scripts/dev.sh
```

The script creates `.env` from the example, installs what is missing and starts everything. `Ctrl+C` stops it all and keeps the data.

| Part | Address |
|---|---|
| Web app | <http://localhost:5173> |
| API gateway (GraphQL), the only entry for the web app | [GraphiQL](http://127.0.0.1:8000/api/graphql) |
| Bed service API | [Swagger](http://127.0.0.1:8001/docs) or [ReDoc](http://127.0.0.1:8001/redoc) |

To read the APIs without running anything: [`openapi.json`](microservices/bed-service/openapi.json) (REST) and [`schema.graphql`](gateway/schema.graphql) (GraphQL). Both come from the code, and the tests fail when they are out of date: [how to update them](docs/runbooks/run-locally.md#contratos) (in Portuguese).

The web app opens on the bed map, drawn from the registry. To admit a fictional patient, choose a free bed and then **Internar paciente**. The patients already in beds were admitted by the same rules of the service.

The card of a bed also releases it or rejects its cleaning, and blocks or unblocks it, always after a confirmation. The map reads the data again every 30 seconds. The picture uses the data of the tests:

![The real web app today: the map of the 2nd floor of the fictional hospital, and the card of a bed that waits for its release](docs/images/bed-map-app.png)

The real admission, with the warnings and the reason:

![The Internar paciente window in the real web app: two warnings and the reason field](docs/images/admission-app.png)

The menu leads to the cleaning queue, at <http://localhost:5173/limpeza>. The picture uses the data of the tests:

![Cleaning queue in the real web app: one bed being cleaned and one waiting, with the reason of the rejection](docs/images/cleaning-app.png)

To open the prototypes, run the command below and visit <http://localhost:5500/bed-map.html>.

```bash
python3 -m http.server 5500 --bind 127.0.0.1 --directory docs/prototypes
```

## Tests

```bash
uv run --directory microservices/bed-service pytest -m "not integration"
npm --prefix gateway test
npm --prefix microfrontends/shell test
npm --prefix microfrontends/beds test
npm --prefix microfrontends/housekeeping test
npm --prefix e2e test
```

The last one opens the web app in a real browser, which has to be [downloaded once](docs/runbooks/run-locally.md#testes-no-navegador). The integration test needs the database running. All the checks and common problems are in the [runbook](docs/runbooks/run-locally.md).

### The whole product, on GitHub

On every pull request, GitHub Actions starts a temporary machine with the web app, the gateway, the bed service and a real PostgreSQL. The end-to-end (E2E) test admits a fictional patient in the browser, reloads the page and checks that the bed is still occupied. Then it starts and finishes a cleaning. At the end, everything is erased.

![From the push to the result, in Portuguese: the temporary machine, the programs, the database and the five steps of the test](docs/diagrams/architecture/ci-whole-product.png)

Every pull request goes through the same checks: tests, the apps talking to each other, documentation links, Terraform, workflow security and new dependencies. Details: [delivery pipeline](docs/plans/delivery-pipeline.md) (in Portuguese).

## Project structure

| Folder | Content |
|---|---|
| `gateway` | GraphQL, the only entry point of the web app |
| `microservices/bed-service` | Beds, admissions, blocks and cleaning |
| `microfrontends/shell` | Shell of the web app: opens the page and each app |
| `microfrontends/beds` | Bed map, [published on its own](docs/adr/0012-microfrontends.md) |
| `microfrontends/housekeeping` | Cleaning queue, also published on its own |
| `e2e` | Tests of the whole product in a real browser, the only folder that knows several parts |
| `docs` | Plans, rules, decisions, diagrams and prototypes, in Portuguese |
| `infra` | Local PostgreSQL, the images running together and [Terraform](infra/terraform/README.md) for AWS, not applied yet |
| `scripts` | `dev.sh`, which runs everything |

Each component installs, tests and builds on its own, without any file of another folder. The CI proves it on a copy outside the repository: [independent components](docs/adr/0013-independent-components.md) (in Portuguese).

## Roadmap

Decisions and evidence: [product plan](docs/plans/product-plan.md). What each person can do: [use cases](docs/domain/use-cases.md). Both are in Portuguese.

- [x] Domain rules, diagrams and prototypes
- [x] Foundation: gateway, bed service, web app and CI
- [ ] **Phase 1, beds.** Checked: already works on screen
  - [x] Bed map, built from the registry
  - [x] Admission
  - [x] Cleaning: start and finish
  - [x] Release or reject the cleaning, block and unblock the bed
  - [x] Discharge and departure
  - [ ] Reservation: works in the services, no screen yet
  - [ ] Transfer within the hospital: works in the services, no screen yet
  - [ ] History: already recorded, still needs a query and a screen
- [ ] **Phase 2, operation:** login, screen to register floors and beds, alerts, live updates and indicators
- [ ] **Phase 2b, network of units:** hospital registry from open data and bed requests between units
- [ ] **Phase 3, management AI:** read-only assistant and occupancy forecast, kept only if it beats a simple average
- [ ] **Phase 4, cloud:** AWS with Terraform, tested locally first. The images and the spend control are ready
- [ ] **Phase 5, later:** finance first, then the 3D map with real data, public health queues and clinic modules

## Limits

- All data is synthetic. No real patient, professional or hospital.
- Today it does not suggest medicines, diagnoses or treatments. A [separate study](docs/plans/clinical-ai.md), with fictional patients and the doctor deciding, is planned (in Portuguese).
- The bed rules are project choices. A hospital professional must review them before any real use.
- It is for local use only. There is no login yet, so do not expose it to the internet.

## License

[MIT](LICENSE). The fonts keep their own license, the SIL Open Font License.
