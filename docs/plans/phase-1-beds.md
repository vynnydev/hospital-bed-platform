# Fase 1: ciclo do leito

> Situação: em andamento. Regras do leito aprovadas em 26/dez/2026.
> Regras do negócio: [bed-states.md](../domain/bed-states.md). Termos: [glossary.md](../domain/glossary.md).

## 1. Objetivo

Controlar um leito do começo ao fim: internar, transferir, dar alta, limpar, liberar e bloquear, com histórico de quem fez o quê.

**Critério principal:** 50 pedidos simultâneos pelo mesmo leito resultam em exatamente 1 ocupação, provado por teste.

## 2. O que entra e o que não entra

| Entra | Não entra | Onde fica |
|---|---|---|
| Cadastro de andar, área, quarto e leito, com tipo: internação, observação ou extra | Planta com medidas reais | Fase 5, se fizer sentido |
| Mapa 2D montado a partir do cadastro | Mapa 3D | Fase 5 |
| Internação, alta, saída e transferência entre leitos | Reserva com data futura | A definir |
| Fila de limpeza em tela simples | Alertas, mensageria e atualização ao vivo | Fase 2 |
| Bloqueio com motivo | Convênio | Fase 2 |
| Auditoria com usuários fictícios | Login e QR Code | Fase 2 |
| Pacientes e hospitais 100% sintéticos | Dado de paciente real | Nunca |
| | Dados públicos de ocupação por hospital, sem pacientes, só para testar a previsão | Fase 3 |
| | Cadastro dos objetos de cada quarto. O protótipo em 3D mostra com dados simulados | A definir |

Sem login, a API roda só na máquina local e no CI. Ela não vai para a internet nesta fase.

## 3. Antes de começar

A branch `docs/phase-0-discovery` termina quando houver:

- [x] Glossário revisado
- [x] Estados e regras do leito revisados
- [x] BPMN do caminho normal e dos problemas
- [x] Decisões do projeto para o que varia por hospital
- [ ] ADRs da seção 5
- [ ] Diagrama de arquitetura e tokens de cor
- [ ] Protótipo do mapa, do detalhe do leito e do painel

`chore/project-foundation` pode começar antes, porque não depende das regras do hospital. As outras branches esperam.

## 4. Arquitetura

| Parte | Escolha |
|---|---|
| Web | React, TypeScript, Vite, Tailwind e shadcn/ui: casca em `microfrontends/shell` e telas de leitos em `microfrontends/beds`. Ver a decisão [0012](../adr/0012-microfrontends.md) |
| Serviços | `gateway` em TypeScript com GraphQL; `microservices/bed-service` em Python com FastAPI. Ver as decisões [0001](../adr/0001-gateway-and-services.md) e [0002](../adr/0002-graphql-gateway.md) |
| Banco | PostgreSQL |
| Local | PostgreSQL em container; API e web direto no terminal |
| CI | GitHub Actions: lint, tipos, testes e build |

### Módulos do `bed-service`

| Módulo | Responsabilidade |
|---|---|
| `beds` | Cadastro, estado, reserva e bloqueio do leito; dados do mapa |
| `admissions` | Internação, ocupação, alta, saída e transferência |
| `housekeeping` | Tarefas de limpeza |
| `audit` | Registro e consulta do histórico |

- Cada módulo tem `domain`, `application`, `infrastructure` e `presentation`. As dependências apontam para dentro.
- A transferência fica em `admissions`, porque troca a ocupação de uma internação.
- Um caso de uso que envolve mais de um módulo usa uma única transação. Um módulo chama o outro pela camada `application`, nunca pelas tabelas dele.

### Como o banco evita dois pacientes no mesmo leito

1. A operação trava o quarto, o leito e o pedido de leito, sempre nessa ordem, antes de conferir as regras.
2. Um índice único parcial aceita só uma ocupação aberta por leito, e outro só uma por internação.
3. Quem perde a disputa recebe `409 Conflict`, com uma mensagem clara.
4. Transferências travam os dois leitos sempre na mesma ordem, para evitar deadlock.

A trava organiza a disputa; o índice é a garantia final, mesmo que o código tenha um erro. Motivos e prova: [0005](../adr/0005-one-occupancy-guaranteed-by-the-database.md).

## 5. ADRs a escrever

| Nº | Decisão |
|---|---|
| [0001](../adr/0001-gateway-and-services.md) | Gateway e serviços separados por transação (aceita) |
| [0002](../adr/0002-graphql-gateway.md) | Gateway em TypeScript com GraphQL (aceita) |
| [0003](../adr/0003-delivery-pipeline.md) | Esteira de entrega (aceita) |
| 0004 | React com Vite em vez de Next.js |
| [0005](../adr/0005-one-occupancy-guaranteed-by-the-database.md) | Ocupação única garantida pelo banco (aceita) |
| 0006 | Clean Architecture com teste que protege o domínio |
| [0007](../adr/0007-audit-with-fictional-users.md) | Auditoria com usuários fictícios antes do login (aceita) |
| [0008](../adr/0008-bed-map-from-the-registry.md) | Mapa 2D montado a partir do cadastro; 3D como experimento (aceita) |
| 0009 | PostgreSQL como banco principal |

## 6. Branches

Uma por vez, na ordem. Cada uma tem quantos commits precisar e termina em um PR.

| # | Branch | Entrega | Pronto quando |
|---|---|---|---|
| 1 | `chore/project-foundation` | Estrutura do monorepo, API e web mínimas, PostgreSQL local, migrações e CI | Um comando documentado sobe cada parte; o CI passa e falha se o domínio importar framework, banco ou SDK da AWS |
| 2 | `feat/bed-registry` | Cadastro com tipo, lado e ordem, gerador de dados sintéticos e rota que devolve um andar completo | O gerador cria sempre os mesmos dados; ids não se repetem |
| 3 | `feat/bed-map` | Mapa 2D com troca de andar e área e filtro por estado | Um leito novo aparece no mapa sem mudar código; estado tem ícone e texto; funciona pelo teclado |
| 4 | `feat/patient-admission` | Internar, alertas de compatibilidade e auditoria | Teste dos 50 pedidos simultâneos passa |
| 5 | `feat/bed-blocking` | Bloquear e desbloquear com motivo | Leito ocupado ou reservado não pode ser bloqueado |
| 6 | `feat/bed-cleaning` e `feat/patient-discharge` | Fila de limpeza e liberação; depois, alta e saída | O leito só volta a livre depois da liberação |
| 7 | `feat/bed-reservation` | Reservar, cancelar e vencer | Reserva vencida não segura o leito; não há duas ativas |
| 8 | `feat/bed-transfer-request` e `feat/bed-transfer` | Pedido e aprovação; depois, a troca de leito | Uma falha no meio não muda nenhum dos dois leitos |
| 9 | `feat/bed-details` | Ficha do leito com histórico | Mostra quem fez cada mudança e quando |
| 10 | `test/phase-1-e2e` | Ciclo completo em teste E2E | Passa no GitHub Actions |

- A branch 2 entrega o cadastro só no serviço de leitos.
- A branch 3 foi dividida em dois PRs, para facilitar a revisão: `feat/bed-map-base`, com as consultas do gateway e o visual, e `feat/bed-map`, com a tela do mapa.
- A branch 4 também foi dividida em dois PRs: `feat/patient-admission`, com o serviço e o gateway, e `feat/patient-admission-screen`, com a tela.
- A branch 6 também são dois PRs, com a limpeza primeiro. Assim, nenhum leito chega a "aguardando limpeza" sem ter como sair.
- A branch 8 também são dois PRs. O primeiro vai do pedido até o leito de destino reservado, e o segundo inicia e conclui a troca.
- Toda internação parte de um pedido de leito. Por enquanto, os pedidos vêm do gerador de dados; registrar um pedido (BED-23) é uma entrega própria, depois da internação.
- O hospital escolher impedir, em vez de alertar, fica para depois. Hoje o alerta sempre permite seguir com justificativa.
- A branch 6 cria a tarefa de limpeza. Por isso, na branch 5, o desbloqueio leva o leito a "aguardando limpeza" e a tarefa passa a ser criada na 6.
- Os testes no navegador começam em `test/web-playwright`, antes da branch 10. Cada tela nova traz os seus; a branch 10 fica com o ciclo completo. O caminho até o banco já é testado no job `smoke`, com uma internação.
- A auditoria começa na branch 4 e toda branch seguinte grava os seus eventos.

### Regras das branches

- Nome em inglês: `feat/`, `fix/`, `chore/`, `docs/` ou `test/`.
- Nasce da `main` atualizada e volta para ela por PR.
- O PR só entra com o CI passando. A `main` sempre funciona.
- Commits em inglês, pequenos, com um assunto cada.

## 7. Testes

| Nível | O que prova | Onde roda |
|---|---|---|
| Unitário | Regras e mudanças de estado, sem banco | Máquina e CI |
| Integração | Casos de uso com PostgreSQL real, incluindo a concorrência | Máquina, só o que mudou; CI, todos |
| Navegador | A web pronta no Chromium, com o gateway real e o serviço de leitos simulado | Máquina, só o que mudou; CI, todos |
| E2E | Ciclo completo pela tela, com o banco | Só no CI |

### Teste dos 50 pedidos

- 50 internações diferentes pedem o mesmo leito livre ao mesmo tempo.
- Cada pedido usa a própria conexão, e todos partem juntos. Se dividissem uma conexão, entrariam em fila e o teste não provaria nada.
- Resultado esperado: 1 sucesso, 49 conflitos, 1 ocupação aberta e 1 evento de auditoria da internação.
- O teste também roda sem a trava, só com o índice, para provar que o banco segura sozinho.

## 8. Pronto para fechar a fase

- [ ] As 10 branches estão na `main`
- [ ] Testes unitários, de integração e E2E passam no CI
- [ ] Nenhum número da tela é fixo ou aleatório sem o aviso "simulado"
- [ ] Um guia em `docs/runbooks/` permite rodar o projeto do zero
- [ ] Contraste e teclado conferidos nas telas
- [ ] ADRs atualizados com o que mudou no caminho

## 9. Riscos

| Risco | O que fazer |
|---|---|
| As regras não correspondem à rotina de um hospital | Deixar configurável o que varia; revisar com um profissional antes de uso real; manter as regras só no domínio, para mudar em um lugar |
| Camadas demais para um CRUD simples | Interface só na fronteira externa; simplificar a camada que apenas repassa dados |
| Máquina com pouca memória | Um processo pesado por vez; build completo e E2E no CI |
| O escopo crescer de novo | O que não está na seção 2 espera a próxima fase |
| Expor segredo, porque o repositório é público | Nenhuma chave no código; só `.env.example`, sem valores reais |
