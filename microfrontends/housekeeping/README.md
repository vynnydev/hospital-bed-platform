# Limpeza

A fila de limpeza, feita para o celular: iniciar e concluir, sempre com confirmação. Não mostra o paciente nem o motivo da saída. A casca da web carrega este aplicativo, e ele também abre sozinho.

## Rodar sozinho

Com Node 24, nesta pasta:

```bash
npm ci
```

```bash
npm run dev
```

Abra <http://localhost:5175/housekeeping/>. Os dados vêm do gateway: sem ele, a tela avisa que o sistema está indisponível.

Para a casca usar a limpeza, construa e sirva os arquivos, na porta 4175:

```bash
npm run build && npm run preview
```

## Conferir

Um por vez: `npm run typecheck`, `npm run lint`, `npm test` e `npm run build`.

## Variáveis

| Variável | O que é |
|---|---|
| `GATEWAY_URL` | Onde o gateway está rodando. Opcional e só para desenvolvimento |

## Como se comporta

- **Atualiza sozinha** a cada 30 segundos e ao voltar para a tela, só com a página visível. Para enquanto há uma pergunta aberta ou uma gravação sem resposta.
- **Sem resposta do sistema,** lê a fila antes de permitir outra tentativa. Nada é repetido sozinho.
- **Recusa nova no gateway** sem texto em `labels.ts` impede a compilação.

## Contratos

- **Casca:** ela espera `CleaningQueue.js` em `/housekeeping/`. Mudar o nome ou o endereço pede mudança no `housekeeping.manifest.json` dela.
- **React:** vem da casca. A versão desta pasta serve para os testes e para abrir sozinho, e precisa ser a mesma.
- **Gateway:** o esquema GraphQL, em `/api/graphql`, no mesmo endereço da página.
- **`src/design`:** cabeçalho, menu, tema e cores. É uma cópia, igual em cada aplicativo.
