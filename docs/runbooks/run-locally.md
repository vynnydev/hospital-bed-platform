# Como rodar na máquina

## O que instalar antes

- Docker, só para o PostgreSQL
- [uv](https://docs.astral.sh/uv/), que também instala o Python certo
- Node 24, na versão do arquivo `.nvmrc`

## Primeira vez

Na raiz do repositório:

```bash
cp .env.example .env
```

```bash
nvm use
```

O `dev.sh`, logo abaixo, instala o que faltar no gateway e em cada aplicativo da web. O `.env` fica só na sua máquina. O Git ignora esse arquivo.

Cada parte também roda sozinha. O README da pasta dela diz como, e o `.env.example` mostra as variáveis.

**Se você já tinha o projeto antes de 31/12/2026,** apague a instalação antiga da raiz, que não é mais usada:

```bash
rm -rf node_modules
```

## Dia a dia

Um comando sobe o banco, os serviços e a web:

```bash
./scripts/dev.sh
```

Abra <http://localhost:5173>. `Ctrl+C` para tudo e mantém os dados do banco. Na primeira vez, o script cria o Hospital Modelo, fictício, com 3 andares e 67 leitos. São 37 pacientes internados e 8 à espera de um leito, todos inventados. Outros 6 já saíram, e os leitos deles estão na limpeza. Um banco criado antes recebe só o que falta.

| Parte | Endereço | Quem chama |
|---|---|---|
| Web | <http://localhost:5173> | Você |
| Mapa de leitos já construído | <http://127.0.0.1:4174/beds/BedMap.js> | A casca da web |
| Limpeza já construída | <http://127.0.0.1:4175/housekeeping/CleaningQueue.js> | A casca da web |
| Gateway | <http://127.0.0.1:8000/api/graphql>, com editor de consultas | A web |
| Serviço de leitos | [Swagger](http://127.0.0.1:8001/docs) ou [ReDoc](http://127.0.0.1:8001/redoc) | O gateway |
| Banco | `127.0.0.1:5433` | O serviço de leitos |

### Mudar o mapa ou a limpeza

A web tem uma casca, em `microfrontends/shell`, e um aplicativo por assunto. O mapa fica em `microfrontends/beds`, e a limpeza, em `microfrontends/housekeeping`. O motivo está na [ADR 0012](../adr/0012-microfrontends.md).

- **Com o `dev.sh`:** depois de mudar um aplicativo, espere o build terminar e recarregue a página.
- **Só o mapa, com a mudança na hora:** com o `dev.sh` ligado, rode em outro terminal e abra <http://localhost:5174/beds/>:

```bash
npm --prefix microfrontends/beds run dev
```

- **Só a limpeza:** o mesmo, com `microfrontends/housekeeping` e <http://localhost:5175/housekeeping/>.

### Mudar o cabeçalho, o menu, o tema ou as cores

Cada aplicativo tem a própria cópia, em `src/design`. Faça a mesma mudança em todos e confira:

```bash
./scripts/check-design.sh
```

## Ver os protótipos

As telas ainda não programadas são arquivos à parte:

```bash
python3 -m http.server 5500 --bind 127.0.0.1 --directory docs/prototypes
```

Abra <http://localhost:5500/dashboard.html>.

## Conferir antes de um PR

Um comando por vez, para não travar uma máquina com pouca memória. Os comandos da casca valem para o mapa, com `--prefix microfrontends/beds`, para a limpeza, com `--prefix microfrontends/housekeeping`, e para o gateway, com `--prefix gateway`.

| Parte | Comando |
|---|---|
| Serviço, estilo | `uv run --directory microservices/bed-service ruff check .` |
| Serviço, tipos | `uv run --directory microservices/bed-service mypy` |
| Serviço, testes sem banco | `uv run --directory microservices/bed-service pytest -m "not integration"` |
| Serviço, todos os testes, com o banco ligado | `uv run --directory microservices/bed-service pytest` |
| Casca, tipos | `npm --prefix microfrontends/shell run typecheck` |
| Casca, estilo | `npm --prefix microfrontends/shell run lint` |
| Casca, testes | `npm --prefix microfrontends/shell test` |
| Casca, build | `npm --prefix microfrontends/shell run build` |
| Visual e acesso ao gateway iguais em todos os aplicativos | `./scripts/check-design.sh` |
| Web inteira, no navegador | `npm --prefix e2e test` |
| Links da documentação | `python3 scripts/check_docs.py` |

O GitHub Actions roda tudo isso em cada PR, com o build, a conversa entre os apps e as verificações de segurança. Lista completa: [esteira de entrega](../plans/delivery-pipeline.md).

Os testes com banco criam um esquema temporário e o apagam no fim. Os seus dados locais não mudam.

## Ver e atualizar a documentação das APIs

Com o `dev.sh` ligado:

| API | Onde ler | Para que serve |
|---|---|---|
| Serviço de leitos, REST | [Swagger](http://127.0.0.1:8001/docs) | Testar uma operação, em **Try it out** |
| Serviço de leitos, REST | [ReDoc](http://127.0.0.1:8001/redoc) | Ler tudo em sequência |
| Gateway, GraphQL | [GraphiQL](http://127.0.0.1:8000/api/graphql), no ícone de livro | Escrever consultas com a documentação ao lado. Só em desenvolvimento |

- **Testar grava de verdade** no seu banco local. Use só dados fictícios.
- **As três páginas precisam de internet:** o navegador baixa a parte visual de fora. Os dados da API ficam na máquina.

### Contratos

Sem ligar nada, leia os arquivos [`openapi.json`](../../microservices/bed-service/openapi.json) e [`schema.graphql`](../../gateway/schema.graphql). Eles são gerados a partir do código: não mude à mão.

Mudou uma rota, um campo ou uma descrição do serviço? Rode na raiz:

```bash
uv run --directory microservices/bed-service python -m bed_service.openapi > microservices/bed-service/openapi.json
```

Mudou o esquema do gateway?

```bash
npm --prefix gateway run contract
```

Os testes de cada componente falham, na máquina e na CI, se o arquivo estiver desatualizado ou se faltar uma descrição. Uma versão nova do FastAPI ou do GraphQL também pode mudar o arquivo: rode o mesmo comando.

## Rodar as imagens

As imagens servem para a nuvem e para a CI. No dia a dia, continue com `./scripts/dev.sh`.

```bash
./scripts/smoke-images.sh
```

O comando constrói as duas imagens, uma por vez, e testa tudo com um banco vazio, na memória. O seu banco local não muda. A porta 8000 precisa estar livre. No fim, os contêineres saem e as imagens ficam.

| Imagem | O que roda |
|---|---|
| `bed-platform/bed-service:local` | O serviço e, em passos separados, a migração (`alembic upgrade head`) e os dados fictícios |
| `bed-platform/gateway:local` | O gateway, sem o editor de consultas |

- **Sem segredo dentro:** `DATABASE_URL` e `BED_SERVICE_URL` chegam só na hora de rodar.
- **Sem privilégio:** os programas não rodam como root e não podem mudar o próprio código.
- **Web:** não tem imagem. O build gera arquivos estáticos, que precisam ficar no mesmo endereço de `/api/graphql`.

## Consultas do gateway

Teste no editor, em <http://127.0.0.1:8000/api/graphql>:

| Consulta | O que devolve |
|---|---|
| `systemStatus` | Se o sistema pode ser usado agora |
| `hospitals` | Hospitais e andares, sem o que há dentro de cada andar |
| `floor(id: "...")` | Um andar completo: áreas, quartos e leitos. Vazio se não existir |
| `bedRequests(hospitalId: "...")` | Pacientes à espera de um leito, por hora do pedido, com o leito reservado para cada um |
| `admissionCheck(bedId: "...", bedRequestId: "...")` | O que impede a internação e os alertas, antes de confirmar |
| `bedOccupant(bedId: "...")` | Quem está no leito, a internação, a alta prevista e a alta dada. Vazio se não houver ninguém |
| `bedReservation(bedId: "...")` | Para quem o leito está reservado, o motivo e o prazo. Vazio se não estiver, ou se o prazo passou |
| `transfers(hospitalId: "...")` | Transferências de leito do hospital: as abertas, por hora do pedido, e as encerradas hoje |
| `transferCheck(transferId: "...", bedId: "...")` | O que impede a aprovação e os alertas do leito escolhido |
| `bedBlock(bedId: "...")` | Por que o leito está bloqueado e desde quando. Vazio se não estiver |
| `cleaningTasks(hospitalId: "...")` | Leitos em limpeza ou à espera dela ou da liberação. Quem espera há mais tempo vem antes |

Se o serviço de leitos falhar, a resposta traz o código `SERVICE_UNAVAILABLE`. O motivo fica só no terminal.

### Internar um paciente

Pela tela: escolha um leito livre no mapa e depois **Internar paciente**.

- A tela envia a internação uma vez só. Se a resposta não chegar, ela não deixa enviar de novo antes de conferir quem está no leito.
- Uma queda da rede ou um erro do gateway conta como "não sabemos": a internação pode ter sido gravada.

Pelo editor do gateway, pegue um leito livre em `floor` e um pedido em `bedRequests`:

```graphql
mutation {
  admitPatient(input: { bedId: "...", bedRequestId: "...", justification: "..." }) {
    ... on PatientAdmitted { admissionId }
    ... on AdmissionRefused { reason warnings }
  }
}
```

A justificativa só é obrigatória quando há alerta. Não escreva nela dados pessoais.

| Resposta | O que significa |
|---|---|
| `bed_not_available` | O leito não está livre, está reservado para outro paciente, ou outra pessoa chegou antes |
| `patient_already_admitted` | O paciente já está internado |
| `different_hospital` | O pedido é de outro hospital |
| `reserved_elsewhere` | O paciente tem reserva em outro leito. Ela é cancelada antes |
| `justification_required` | Há alerta, e falta a justificativa |
| `not_found` | O leito ou o pedido não existe |
| Erro `RESULT_UNKNOWN` | A resposta não chegou. **Pode ter funcionado:** consulte `bedOccupant` antes de tentar de novo |

### Reservar um leito

Pegue um leito livre em `floor` e um pedido em `bedRequests`:

```graphql
mutation {
  reserveBed(input: { bedId: "...", bedRequestId: "...", reason: "...", minutes: 60 }) {
    ... on BedReserved { reservationId expiresAt }
    ... on ReservationRefused { reason }
  }
}
```

- **Prazo:** `minutes` é opcional. Sem ele, valem 2 horas. O máximo são 24 horas.
- **Motivo:** é obrigatório e vai para a auditoria. Não escreva nele dados pessoais nem de saúde.
- **Internar:** use `admitPatient` com o mesmo leito e o mesmo pedido.
- **Cancelar:** `cancelReservation(input: { reservationId: "...", reason: "..." })`. O leito volta a ficar livre, sem limpeza.
- **Vencer:** no horário do prazo, o leito já aparece livre. O histórico registra o vencimento quando alguém usar o leito ou reservar ou internar o mesmo paciente.

| Resposta | O que significa |
|---|---|
| `bed_not_available` | O leito não está livre |
| `patient_already_admitted` | O paciente já está internado |
| `patient_already_reserved` | O paciente já tem outro leito reservado |
| `different_hospital` | O pedido é de outro hospital |
| `reservation_ended` | A reserva já foi usada, cancelada ou venceu |
| `held_for_transfer` | O leito espera uma transferência. Cancele a transferência |
| `reason_required` | Falta o motivo |
| `invalid_duration` | O prazo precisa ficar entre 1 minuto e 24 horas |
| `not_found` | O leito, o pedido ou a reserva não existe |
| Erro `RESULT_UNKNOWN` | **Pode ter funcionado:** consulte `bedReservation` antes de tentar de novo |

### Transferir um paciente para outro leito

É a troca de leito de um paciente internado, no mesmo hospital. Pegue a internação em `bedOccupant`:

```graphql
mutation {
  requestTransfer(input: { admissionId: "...", neededSpecialty: surgery, reason: "..." }) {
    ... on TransferSaved { transferId }
    ... on TransferRefused { reason }
  }
}
```

Depois, escolha um leito livre em `floor` e aprove:

```graphql
mutation {
  approveTransfer(input: { transferId: "...", bedId: "...", minutes: 60, justification: "..." }) {
    ... on TransferSaved { transferId reservedUntil }
    ... on TransferRefused { reason warnings }
  }
}
```

Quando o paciente sair do leito, inicie. Quando ele chegar ao destino, conclua:

```graphql
mutation {
  startTransfer(input: { transferId: "..." }) {
    ... on TransferSaved { transferId }
    ... on TransferRefused { reason warnings }
  }
}
```

```graphql
mutation {
  completeTransfer(input: { transferId: "..." }) {
    ... on TransferSaved { transferId }
    ... on TransferRefused { reason }
  }
}
```

- **Aprovar:** reserva o destino. O paciente continua no leito de origem.
- **Prazo:** `minutes` é opcional, como na reserva. Se ele acabar, o pedido volta a pendente, e `expiredChoice` mostra o leito perdido.
- **Iniciar:** a partir daqui, o destino fica reservado sem prazo. Se surgiu um alerta depois da aprovação, a resposta é `justification_required`: envie de novo com `justification`.
- **Concluir:** o destino fica ocupado, e a origem vai para a limpeza. A espera na fila conta desde o início do trajeto.
- **Encerrar:** `rejectTransfer` e `withdrawTransfer` valem enquanto o pedido está pendente. `cancelTransfer` vale depois da aprovação, também durante o trajeto, e libera o destino. As três recebem `transferId` e `reason`.
- **Saída do paciente:** `confirmDeparture` cancela a transferência aberta e libera o destino.
- **Textos:** o motivo é obrigatório, e a justificativa só quando há alerta. Os dois vão para a auditoria. Não escreva neles dados pessoais nem de saúde.

| Resposta | O que significa |
|---|---|
| `admission_closed` | O paciente já saiu |
| `already_requested` | O paciente já tem um pedido aberto |
| `step_changed` | Outra pessoa mudou o pedido antes, ou o prazo do destino acabou. Consulte `transfers` |
| `reservation_expired` | O prazo do destino acabou antes do início. Aprove de novo, com um leito livre |
| `transfer_closed` | O pedido já terminou |
| `bed_not_available` | O leito escolhido não está livre |
| `different_hospital` | O leito é de outro hospital. Ir para lá é uma saída |
| `justification_required` | Há alerta, e falta a justificativa |
| `reason_required` | Falta o motivo |
| `invalid_duration` | O prazo precisa ficar entre 1 minuto e 24 horas |
| `not_found` | A internação, o pedido ou o leito não existe |
| Erro `RESULT_UNKNOWN` | **Pode ter funcionado:** consulte `transfers` antes de tentar de novo |

### Bloquear e desbloquear um leito

Pela tela: escolha o leito no mapa e depois **Bloquear leito** ou **Desbloquear leito**. Um leito ocupado ou reservado não mostra essas ações.

Pelo editor do gateway:

```graphql
mutation {
  blockBed(input: { bedId: "...", reason: maintenance, note: "..." }) {
    ... on BedBlocked { blockId }
    ... on BedChangeRefused { reason }
  }
}
```

- **Motivos:** `maintenance`, `isolation`, `staff_shortage` ou `other`. O detalhe (`note`) só é obrigatório em `other`. Não escreva nele dados pessoais.
- **Desbloquear:** `unblockBed(bedId: "...")`, com o resultado `BedUnblocked` ou `BedChangeRefused`. O leito vai para "aguardando limpeza" e entra na fila.

| Resposta | O que significa |
|---|---|
| `bed_occupied` | Há um paciente no leito. Ele sai ou é transferido antes |
| `bed_reserved` | O leito está reservado. A reserva é cancelada antes |
| `already_blocked` | O leito já está bloqueado |
| `not_blocked` | Só se desbloqueia um leito bloqueado |
| `note_required` | Falta o detalhe do motivo `other` |
| `not_found` | O leito não existe |
| Erro `RESULT_UNKNOWN` | **Pode ter funcionado:** consulte `bedBlock` antes de tentar de novo |

### Limpar e liberar um leito

Pela tela: a página **Limpeza** inicia e conclui. Depois, no mapa, o cartão do leito mostra **Liberar leito** e **Reprovar limpeza**.

Pelo editor do gateway, pegue o `id` da tarefa em `cleaningTasks` e siga a ordem. Cada operação devolve `CleaningStepTaken`, com o novo estado do leito, ou `CleaningRefused`, com o motivo:

| Operação | O leito passa a |
|---|---|
| `startCleaning(taskId: "...")` | Em limpeza |
| `finishCleaning(taskId: "...")` | Aguardando liberação |
| `releaseBed(taskId: "...")` | Livre |
| `rejectCleaning(input: { taskId: "...", note: "..." })` | Aguardando limpeza, no mesmo lugar da fila. O motivo é obrigatório; não escreva nele dados pessoais |

| Resposta | O que significa |
|---|---|
| `step_changed` | Outra pessoa agiu antes, ou ainda não é a hora desta etapa |
| `task_closed` | O leito já foi liberado, ou foi bloqueado |
| `note_required` | Falta o motivo da reprovação |
| `not_found` | A tarefa não existe |
| Erro `RESULT_UNKNOWN` | **Pode ter funcionado:** consulte `cleaningTasks` antes de tentar de novo |

### Dar alta e confirmar a saída

Pela tela: escolha um leito ocupado no mapa. O cartão mostra **Registrar alta**, **Confirmar saída** e **Informar alta prevista**. Depois da alta, mostra **Confirmar saída** e **Cancelar alta**.

Pelo editor do gateway, pegue o `admissionId` em `bedOccupant`. As operações recebem a internação, e não o leito: assim, uma tela antiga não tira o paciente errado.

```graphql
mutation {
  confirmDeparture(input: { admissionId: "...", reason: discharge }) {
    ... on DischargeSaved { admissionId }
    ... on DischargeRefused { reason }
  }
}
```

| Operação | O que faz |
|---|---|
| `planDischarge(input: { admissionId: "...", date: "2027-01-05" })` | Informa ou muda a alta prevista. É opcional, e `date: null` apaga |
| `orderDischarge(admissionId: "...")` | Registra a alta dada pela equipe. O leito continua ocupado |
| `cancelDischarge(input: { admissionId: "...", reason: "..." })` | Cancela a alta dada. O motivo é obrigatório; não escreva nele dados pessoais |
| `confirmDeparture(input: { admissionId: "...", reason: ... })` | Encerra a internação. O leito vai para "aguardando limpeza" e entra na fila |

- **Motivos da saída:** `discharge`, `withdrawal`, `evasion`, `external_transfer` ou `death`. Só `discharge` exige a alta dada antes.
- O sistema registra a decisão da equipe. Ele nunca sugere uma alta.

| Resposta | O que significa |
|---|---|
| `admission_closed` | O paciente já saiu |
| `bed_changed` | O paciente mudou de leito enquanto a operação esperava. Consulte de novo |
| `discharge_not_ordered` | Falta registrar a alta |
| `discharge_already_ordered` | A alta já foi dada. Para mudar a previsão, cancele a alta antes |
| `reason_required` | Falta o motivo do cancelamento |
| `invalid_date` | A data é anterior ao dia da internação, no horário de Brasília |
| `not_found` | A internação não existe |
| Erro `RESULT_UNKNOWN` | **Pode ter funcionado:** consulte `bedOccupant` antes de tentar de novo |

## Testes no navegador

Ficam em `e2e/`, a única pasta que conhece várias partes. Na primeira vez, instale os testes:

```bash
npm --prefix e2e ci
```

Depois, baixe o navegador deles, perto de 130 MB:

```bash
npm --prefix e2e exec -- playwright install --only-shell chromium
```

- O teste faz o build da casca, do mapa e da limpeza e abre a página no Chromium, sem janela. Não precisa de banco nem dos outros programas ligados.
- O código do gateway roda dentro do teste, então o gateway e os três aplicativos da web também precisam do `npm ci`. Só o serviço de leitos é simulado: um servidor HTTP em `e2e/bed-service.ts`, que também sabe perder uma resposta.
- O `e2e/refusals.e2e.ts` confere se a web tem um texto para cada recusa do gateway. Uma recusa nova sem texto faz o teste falhar.
- O esquema do gateway confere cada consulta da web e cada resposta simulada. Se um dos dois mudar sozinho, o teste falha.
- Roda um teste por vez, sem repetir os que falham. As portas 4173, 4174 e 4175 precisam estar livres.

### Com o banco de verdade, só na CI

O job `smoke` liga a web, o gateway, o serviço e o PostgreSQL, sem nada simulado. O teste `e2e/admission.smoke.ts` interna um paciente, recarrega a página e confere o leito ocupado. O `e2e/cleaning.smoke.ts` inicia e conclui a limpeza de um leito do mesmo jeito. O `e2e/cycle.smoke.ts` leva um leito de livre a livre: interna, dá alta, confirma a saída, limpa, reprova, limpa de novo e libera. Ele também bloqueia e desbloqueia outro leito. Os mesmos passos rodam com o serviço simulado em `e2e/cycle.e2e.ts`.

- **Grava no banco**, e a auditoria não pode ser apagada. Por isso, só roda no GitHub Actions e em um banco que começa vazio. O `npm --prefix e2e test` não o inclui.
- Fora da CI, `scripts/smoke.sh` só aplica as migrações e faz as duas consultas de sempre.
- Se falhar, o fim dos logs do serviço e do gateway aparece no próprio job.

## Cadastro de leitos

Ainda não há tela para cadastrar. O que for criado aparece no mapa ao recarregar a página. As rotas aparecem em <http://127.0.0.1:8001/docs>:

| Rota | O que faz |
|---|---|
| `GET /hospitals` | Lista os hospitais e os andares |
| `GET /floors/{id}` | Devolve um andar completo: áreas, quartos e leitos |
| `POST /hospitals/{id}/floors` | Cadastra um andar |
| `POST /floors/{id}/departments` | Cadastra uma área |
| `POST /departments/{id}/rooms` | Cadastra um quarto |
| `POST /rooms/{id}/beds` | Cadastra um leito |

Nome ou posição repetidos no mesmo lugar recebem `409`. Um lugar que não existe recebe `404`. Ainda não há rota para mudar ou apagar.

A área aceita uma especialidade opcional: `intensive_care`, `internal_medicine`, `surgery` ou `pediatrics`.

Para criar só os dados fictícios: `uv run --directory microservices/bed-service python -m bed_service.seed`.

## Problemas comuns

| Sintoma | Causa provável |
|---|---|
| A tela mostra "Sistema indisponível" | Um serviço está parado ou não alcança o banco. A consulta `{ systemStatus { services { name ready } } }` no gateway diz qual |
| O gateway diz que o `bed-service` não está pronto, mas <http://127.0.0.1:8001/health/live> responde 200 | O banco está parado ou o `DATABASE_URL` está errado |
| `Field required` para `database_url`, ou `BED_SERVICE_URL must be an http(s) URL` | Falta o `.env`, ou ele está sem uma linha do `.env.example` |
| `Unexpected error` na resposta do gateway | O motivo está no terminal, com o mesmo código do cabeçalho `x-request-id` |
| `error getting credentials` ao baixar a imagem no WSL | O WSL não conseguiu falar com o Docker Desktop do Windows. Tente de novo ou reinicie o Docker Desktop |
| A tela mostra "Esta parte do sistema não abriu" | O aplicativo daquela página não foi construído ou não está rodando: porta 4174 para o mapa, 4175 para a limpeza. O motivo está no terminal do `dev.sh` |
| Senha recusada depois de mudar o `.env` | O PostgreSQL guarda a senha da primeira vez. `down -v` recria o banco e **apaga os dados locais** |

## Por que cada dependência existe

| Dependência | Motivo |
|---|---|
| FastAPI e Uvicorn | Rotas, validação e servidor dos serviços |
| SQLAlchemy e Psycopg | Acesso ao PostgreSQL com transações explícitas |
| Alembic | Mudanças do banco versionadas junto do código |
| pydantic-settings | Configuração por ambiente, com erro claro se faltar algo |
| httpx2 | Cliente usado pelos testes de rota do serviço |
| Ruff, mypy e pytest | Estilo, tipos e testes dos serviços |
| graphql e graphql-yoga | Esquema e servidor do gateway |
| React, Vite e Tailwind | Interface, build e estilos |
| `@module-federation/vite` | Liga a casca aos aplicativos da web, publicados em separado. O modo é experimental, então a versão é exata. Ele traz o `ws` 8.23.1, com falhas conhecidas: o `overrides` do `package.json` de cada aplicativo o troca pelo 8.23.4. Tirar a regra quando o plugin pedir uma versão corrigida |
| Fontes Marcellus e Figtree | Nome do produto e textos da tela. Vão junto no build, sem buscar nada de fora |
| ESLint, Vitest, jsdom e Testing Library | Estilo da web e do gateway; testes da web |
| Playwright | Testa a web pronta em um navegador de verdade: estilo aplicado, teclado, celular e falhas, que o jsdom não mostra |

O TypeScript fica na série 6.0 porque o `typescript-eslint` ainda não aceita a 7.
