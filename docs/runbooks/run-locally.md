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

```bash
npm --prefix apps/web ci
```

```bash
npm --prefix apps/gateway ci
```

O `.env` fica só na sua máquina. O Git ignora esse arquivo.

## Dia a dia

Um comando sobe o banco, os serviços e a web:

```bash
./scripts/dev.sh
```

Abra <http://localhost:5173>. `Ctrl+C` para tudo e mantém os dados do banco.

| Parte | Endereço | Quem chama |
|---|---|---|
| Web | <http://localhost:5173> | Você |
| Gateway | <http://127.0.0.1:8000/api/graphql>, com editor de consultas | A web |
| Serviço de leitos | <http://127.0.0.1:8001/docs> | O gateway |
| Banco | `127.0.0.1:5433` | O serviço de leitos |

## Ver os protótipos

As telas ainda não programadas são arquivos à parte:

```bash
python3 -m http.server 5500 --bind 127.0.0.1 --directory docs/prototypes
```

Abra <http://localhost:5500/dashboard.html>.

## Conferir antes de um PR

Um comando por vez, para não travar uma máquina com pouca memória. No gateway, os comandos são os da web: troque `apps/web` por `apps/gateway`.

| Parte | Comando |
|---|---|
| Serviço, estilo | `uv run --directory apps/bed-service ruff check .` |
| Serviço, tipos | `uv run --directory apps/bed-service mypy` |
| Serviço, testes sem banco | `uv run --directory apps/bed-service pytest -m "not integration"` |
| Serviço, todos os testes | `uv run --directory apps/bed-service pytest` |
| Web, tipos | `npm --prefix apps/web run typecheck` |
| Web, estilo | `npm --prefix apps/web run lint` |
| Web, testes | `npm --prefix apps/web test` |
| Links da documentação | `python3 scripts/check_docs.py` |

O GitHub Actions roda tudo isso em cada PR, com o build, a conversa entre os apps e as verificações de segurança. Lista completa: [esteira de entrega](../plans/delivery-pipeline.md).

## Problemas comuns

| Sintoma | Causa provável |
|---|---|
| A tela mostra "Sistema indisponível" | Um serviço está parado ou não alcança o banco. A consulta `{ systemStatus { services { name ready } } }` no gateway diz qual |
| O gateway diz que o `bed-service` não está pronto, mas <http://127.0.0.1:8001/health/live> responde 200 | O banco está parado ou o `DATABASE_URL` está errado |
| `Field required` para `database_url`, ou `BED_SERVICE_URL must be an http(s) URL` | Falta o `.env`, ou ele está sem uma linha do `.env.example` |
| `Unexpected error` na resposta do gateway | O motivo está no terminal, com o mesmo código do cabeçalho `x-request-id` |
| `error getting credentials` ao baixar a imagem no WSL | O WSL não conseguiu falar com o Docker Desktop do Windows. Tente de novo ou reinicie o Docker Desktop |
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
| Fonte Marcellus | Nome do produto. Vai junto no build, sem buscar nada de fora |
| ESLint, Vitest, jsdom e Testing Library | Estilo da web e do gateway; testes da web |

O TypeScript fica na série 6.0 porque o `typescript-eslint` ainda não aceita a 7.
