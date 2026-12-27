# 0003. Branches curtas e uma esteira única

- **Situação:** proposta em 27/12/2026. Vale quando o PR da esteira for aceito
- **Plano completo:** [delivery-pipeline.md](../plans/delivery-pipeline.md)

## Contexto

A CI testava cada app sozinho. Nada impedia um push direto na `main`, um PR com teste falhando ou uma dependência com falha conhecida. Também faltava um caminho definido até a nuvem.

## Decisão

1. **GitHub Flow:** a `main` está sempre pronta para publicar. Cada mudança sai dela em uma branch curta e volta por PR.
2. **Uma verificação obrigatória, `ci-passed`:** ela reúne todas as outras. Um job novo entra nela, sem mudar a regra da `main`.
3. **Mesma esteira para todos os apps.** Os passos de publicação entram depois, na mesma sequência.

## Comparação

| Critério | GitHub Flow | Git Flow |
|---|---|---|
| Branches permanentes | `main` | `main` e `develop`, mais as de versão |
| Combina com | Uma versão no ar, entrega contínua | Várias versões mantidas ao mesmo tempo |
| Conflitos | Menores, com branches curtas | Maiores, com branches longas |
| Exige | Testes confiáveis e PR pequeno | Mais trabalho de junção |

O [autor do Git Flow](https://nvie.com/posts/a-successful-git-branching-model/) recomenda um fluxo mais simples, como o GitHub Flow, para quem faz entrega contínua. A pesquisa [DORA](https://dora.dev/capabilities/trunk-based-development/) associa desempenho melhor a três ou menos branches ativas e a juntar o código ao menos uma vez por dia.

## Consequências

- Todo ajuste passa por PR, mesmo de uma linha.
- A branch precisa estar atualizada com a `main` antes do merge. Isso repete a CI.
- O merge cria um commit de junção, e a branch continua no GitHub depois dele.
- Com uma pessoa só no projeto, não há aprovação obrigatória: o GitHub não deixa o autor aprovar o próprio PR.

## Quando rever

- Se outra pessoa entrar no projeto: exigir uma aprovação.
- Se for preciso manter duas versões ao mesmo tempo.
- Se a CI passar de 10 minutos.
