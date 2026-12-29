# Documentação

| Pasta | Conteúdo |
|---|---|
| `plans/` | **Comece por `product-plan.md`:** decisões, ordem e evidências. Plano técnico de cada fase (`phase-1-beds.md`) e visão do futuro (`clinic-vision.md`), plano de telas (`screens.md`), filas do SUS (`public-health.md`), telemedicina (`telemedicine.md`), esteira de entrega (`delivery-pipeline.md`), financeiro (`finance.md`), custo e suporte do software (`platform-operations.md`), estudo de IA clínica (`clinical-ai.md`) e guia de cuidado para a enfermagem (`nursing-care.md`) |
| `research/` | Pesquisas com fontes: tecnologia para hospitais do SUS e particulares (`hospital-technology-study.md`) e dúvidas respondidas (`questions-and-answers.md`) |
| `adr/` | Decisões de arquitetura, uma por arquivo (`0001-gateway-and-services.md`...) |
| `domain/` | Casos de uso (`use-cases.md`), glossário e regras do leito |
| `runbooks/` | Como rodar, testar e resolver problemas |
| `prototypes/` | Telas para aprovar antes de programar, com dados simulados. Abrem direto no navegador |
| `images/` | Imagens usadas no README: protótipos e a tela real (`bed-map-app.png`) |
| `diagrams/architecture/` | Diagramas de arquitetura |
| `diagrams/bpmn/` | Fluxos: ciclo do leito, problemas, transferência, alta com pendências, vaga entre hospitais, fila do SUS, estudo de IA clínica, guia de cuidado e conta da internação |

Cada diagrama tem dois arquivos com o mesmo nome: `.drawio` (editável) e `.png` (exportado). A divisão da web está em `diagrams/architecture/microfrontends`.

Em `diagrams/architecture/`: serviços de hoje (`current-services`) e planejados (`services`), alvo na AWS (`aws-target`), entrega de eventos (`event-delivery`), laboratório de dados (`data-lab`), financeiro (`finance-flow`), custo e suporte do software (`platform-operations`) e teste da IA de enfermagem (`nursing-ai-test`).
