# Casca da web

Abre a página, fornece o React e carrega cada aplicativo. Se um aplicativo não abrir, a casca continua na tela e avisa.

## Rodar sozinha

Com Node 24, nesta pasta:

```bash
npm ci
```

```bash
npm run dev
```

Abra <http://localhost:5173>. Sem o mapa rodando, aparece "Esta parte do sistema não abriu": é o esperado.

## Conferir

Um por vez: `npm run typecheck`, `npm run lint`, `npm test` e `npm run build`.

## Variáveis

Só para desenvolvimento, e todas opcionais. Estão em `.env.example`.

| Variável | O que é |
|---|---|
| `BEDS_URL` | Onde o mapa está rodando, já construído |
| `GATEWAY_URL` | Onde o gateway está rodando |

## Contratos

- **Mapa de leitos:** `beds.manifest.json` diz o endereço público, `/beds/`, e o que ele oferece, `BedMap`. Vale na hora do build.
- **React:** a versão desta pasta é a que todos os aplicativos usam.
- **Publicação:** a casca, `/beds/` e `/api/` ficam no mesmo endereço.
- **`src/design`:** cabeçalho, tema e cores. É uma cópia, igual em cada aplicativo.
