# Gateway

API GraphQL e única porta de entrada da web. Junta e traduz os dados dos serviços, sem regra de negócio e sem banco.

## Rodar sozinho

Com Node 24, nesta pasta:

```bash
npm ci
```

```bash
cp .env.example .env
```

```bash
node --env-file=.env --watch src/main.ts
```

Abra <http://127.0.0.1:8000/api/graphql>, com o GraphiQL, o editor de consultas. A documentação do esquema fica no ícone de livro, e a página precisa de internet. Sem o serviço de leitos, as consultas respondem `SERVICE_UNAVAILABLE`.

No repositório do produto, `npm run dev` lê o `.env` da raiz.

## Conferir

Um por vez: `npm run typecheck`, `npm run lint` e `npm test`.

## Variáveis

| Variável | O que é |
|---|---|
| `BED_SERVICE_URL` | Onde está o serviço de leitos. Obrigatória |
| `GATEWAY_HOST` e `GATEWAY_PORT` | Onde o gateway atende. Sem elas, `127.0.0.1` e `8000` |
| `NODE_ENV` | Com `production`, o editor de consultas fica desligado |

Ainda não há login: não abra a porta para fora da máquina.

## Contratos

- **Web:** o esquema GraphQL, no arquivo [`schema.graphql`](schema.graphql), gerado a partir do código.
- **Serviço de leitos:** a API REST dele.

Mudou o esquema ou uma descrição? Atualize o arquivo. Os testes falham se ele ficar para trás:

```bash
npm run contract
```
