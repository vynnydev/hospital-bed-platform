# hospital-bed-platform

Hospital bed management platform: bed map, admissions, transfers, discharges and cleaning workflow. Synthetic data only.

> Work in progress. The project foundation is in place; the bed features come next.

| Folder | Content |
|---|---|
| `apps/gateway` | TypeScript and GraphQL. The only service the web app talks to |
| `apps/bed-service` | Python, FastAPI and PostgreSQL. Beds, admissions and transfers |
| `apps/web` | React, TypeScript, Vite and Tailwind |
| `infra` | Local PostgreSQL with Docker Compose |
| `docs` | Plans, domain rules, decisions and runbooks (in Portuguese) |

To run everything: `./scripts/dev.sh`. Details in [docs/runbooks/run-locally.md](docs/runbooks/run-locally.md).
