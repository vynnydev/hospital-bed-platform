# Serviço de leitos

Leitos, internações, altas, bloqueios, limpeza e histórico. Mudam na mesma transação, por isso ficam juntos. Dados sempre fictícios.

## Rodar sozinho

Precisa do [uv](https://docs.astral.sh/uv/) e de um PostgreSQL 18. Nesta pasta:

```bash
uv sync
```

```bash
cp .env.example .env
```

Ajuste o endereço do banco no `.env`. Depois, crie as tabelas:

```bash
uv run --env-file .env alembic upgrade head
```

Crie o hospital fictício:

```bash
uv run --env-file .env python -m bed_service.seed
```

```bash
uv run --env-file .env uvicorn bed_service.main:app --port 8001
```

Abra o [Swagger](http://127.0.0.1:8001/docs), para testar, ou o [ReDoc](http://127.0.0.1:8001/redoc), para ler. As duas páginas precisam de internet.

## Conferir

Um por vez: `uv run ruff check .`, `uv run mypy` e `uv run pytest -m "not integration"`. Com o banco ligado, `uv run --env-file .env pytest` roda todos.

## Variáveis

| Variável | O que é |
|---|---|
| `DATABASE_URL` | Endereço do PostgreSQL. Obrigatória. Sem ela no ambiente, no repositório do produto, vale o `.env` da raiz |

Ainda não há login: não abra a porta para fora da máquina.

## Contrato

- **Gateway:** a API REST, no arquivo [`openapi.json`](openapi.json), gerado a partir do código.

Mudou uma rota, um campo ou uma descrição? Atualize o arquivo. Os testes falham se ele ficar para trás:

```bash
uv run python -m bed_service.openapi > openapi.json
```
