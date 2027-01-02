# 0013. Componentes independentes

- **Situação:** aceita em 31/12/2026
- **Vale para:** cada pasta de `microfrontends/` e de `microservices/`, e o `gateway`
- **Ajusta:** [0012](0012-microfrontends.md), na pasta comum e no arquivo único de versões

## Contexto

- A casca e o mapa dividiam dependências, configurações e uma pasta de código. Um não podia sair do repositório sem o outro.
- A casca lia a pasta de build do mapa no disco, e só podia ser construída depois dele.

## Decisão

**Cada componente instala, testa e constrói sozinho. Nenhum usa arquivo de outra pasta.**

- **Cada um tem o seu:** dependências, versões, configurações, testes, `.env.example` e README.
- **Cabeçalho, menu, tema e cores são copiados** em `src/design` de cada aplicativo da web. Enquanto estiverem no mesmo repositório, `scripts/check-design.sh` avisa se uma cópia ficar diferente.
- **O acesso ao gateway também é copiado** (`gateway-client.ts` e `use-answer.ts`), e o mesmo script confere. Só essas cópias ficam fora da contagem de código repetido do SonarCloud. O custo: corrigir um erro nelas é corrigir em cada aplicativo.
- **A casca conhece cada aplicativo por um contrato,** `beds.manifest.json` e `housekeeping.manifest.json`: o endereço público e o que ele oferece. Na máquina, `BEDS_URL` e `HOUSEKEEPING_URL` dizem onde cada um está rodando.
- **`e2e/` é a exceção:** testa o produto inteiro, então conhece várias partes.

### O que continua ligado, por contrato

| Partes | Contrato |
|---|---|
| Web e gateway | O esquema GraphQL |
| Gateway e serviço de leitos | A API REST |
| Casca e aplicativos da web | Um `.manifest.json` por aplicativo, os endereços do menu e o React, que a casca fornece |

### O que não separar

Leitos, internação, limpeza e transferência seguem juntos no `bed-service`, porque mudam na mesma transação ([0001](0001-gateway-and-services.md)).

## Como conferimos

Na CI, o job de cada componente copia a pasta dele para fora do repositório. Instalação, testes e build usam só a cópia. Se ele precisar de outra pasta, o job falha.

## Alternativas para a pasta comum

| Opção | Por que não |
|---|---|
| Pacote publicado, com versão | Conta, publicação e versões para manter, com só três aplicativos |
| A casca desenha o cabeçalho | O título e os filtros do mapa ficam nele: as partes ficariam mais presas |
| Manter a pasta comum | Nenhum aplicativo sai sozinho |

## Consequências

- **Ganho:** mover um componente para outro repositório é copiar a pasta, com o histórico se for preciso.
- **Ganho:** a casca é construída sem o mapa, e em qualquer ordem.
- **Custo:** mudar uma cor ou o menu pede a mesma mudança em cada aplicativo.
- **Custo:** uma instalação por aplicativo, com mais disco e mais tempo.
- **Risco:** versões diferentes do React em cada aplicativo. O Dependabot atualiza todos no mesmo PR, e os testes de `e2e/` abrem o produto inteiro.
- **Risco:** o mapa mudar o nome do que oferece sem avisar a casca. Os mesmos testes falham.

## O que levar junto ao mover um componente

- As regras do `.gitignore`, para o `.env` continuar fora do Git.
- O job dele na CI, a regra do Dependabot e a versão do Node, do `.nvmrc`.

## O que ainda falta

Na máquina, o gateway e o serviço de leitos ainda leem o `.env` da raiz quando sobem pelo `dev.sh`. Fora do repositório, recebem as variáveis pelo ambiente, como já acontece nas imagens.

## Quando rever

Com quatro aplicativos da web ou mais: aí o pacote publicado pode compensar.
