# Mapa de leitos

O mapa, a ficha do leito, a internação, a alta e a saída, e as ações do leito vazio: liberar, reprovar a limpeza, bloquear e desbloquear. A casca da web carrega este aplicativo, e ele também abre sozinho.

## Rodar sozinho

Com Node 24, nesta pasta:

```bash
npm ci
```

```bash
npm run dev
```

Abra <http://localhost:5174/beds/>. Os dados vêm do gateway: sem ele, a tela avisa que o sistema está indisponível.

Para a casca usar o mapa, construa e sirva os arquivos, na porta 4174:

```bash
npm run build && npm run preview
```

## Conferir

Um por vez: `npm run typecheck`, `npm run lint`, `npm test` e `npm run build`.

## Variáveis

| Variável | O que é |
|---|---|
| `GATEWAY_URL` | Onde o gateway está rodando. Opcional e só para desenvolvimento |

## Contratos

- **Casca:** ela espera `BedMap.js` em `/beds/`. Mudar o nome ou o endereço pede mudança no `beds.manifest.json` dela.
- **React:** vem da casca. A versão desta pasta serve para os testes e para abrir sozinho, e precisa ser a mesma.
- **Gateway:** o esquema GraphQL, em `/api/graphql`, no mesmo endereço da página.
- **`src/design`:** cabeçalho, menu, tema e cores. É uma cópia, igual em cada aplicativo.
