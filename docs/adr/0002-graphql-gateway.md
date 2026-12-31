# 0002. Gateway em TypeScript com GraphQL

- **Situação:** aceita em 26/12/2026
- **Relacionada:** [0001](0001-gateway-and-services.md)

## Contexto

O primeiro gateway era pequeno, em Python, e só encaminhava chamadas REST. Não havia rota de negócio. Telas como a ficha do leito e o painel vão juntar dados de vários serviços: leito, limpeza e histórico.

## Decisão

Trocar o gateway por um em TypeScript com GraphQL. Os serviços continuam em Python com REST, sem GraphQL dentro deles.

## Comparação

| Critério | GraphQL em TypeScript | REST em Python (anterior) |
|---|---|---|
| Tela com dados de vários serviços | Uma consulta, só com os campos usados | Várias chamadas, ou uma rota feita para cada tela |
| Contrato com a web | Esquema tipado; os tipos da web são gerados dele | Tipos gerados do OpenAPI, um contrato por serviço |
| Linguagem | A mesma da web | A mesma dos serviços |
| Atualização ao vivo | Prevista no GraphQL, com assinaturas | Feita à parte |
| Código a manter | Esquema e resolvers para cada dado novo | Quase nada: a rota nova só é encaminhada |
| Chamadas repetidas aos serviços | Risco de N+1; exige agrupar as buscas | Não acontece no gateway |
| Segurança | Precisa limitar profundidade e custo da consulta | Cada rota já tem um tamanho conhecido |
| Cache HTTP | Exige consultas por GET e trabalho extra | Natural |
| Erros | Precisa traduzir o 409 do leito ocupado em um resultado do esquema | O 409 passa direto |

Fontes: [desempenho](https://graphql.org/learn/performance/) e [segurança](https://graphql.org/learn/security/) na documentação do GraphQL.

## Por que agora

Era a hora mais barata: só havia a rota de saúde para migrar. O ganho aparece quando a ficha e o painel juntarem mais de um serviço. Com um serviço só, o REST seria suficiente.

Escolhas de ferramenta: GraphQL Yoga, porque é pequeno e já traz código de pedido, registros e erros mascarados; o Node 24 roda TypeScript direto, então não há etapa de build.

Condições:

1. O gateway junta e traduz dados. Regra de negócio fica nos serviços.
2. Busca agrupada desde a primeira lista, com teste que conta as chamadas.
3. Limite de profundidade e de custo antes de qualquer publicação.
4. Leito ocupado vira um resultado previsto no esquema, não um erro genérico.
5. Um esquema só, no gateway. Sem federação.

### Situação das condições

| Condição | Hoje |
|---|---|
| 1 e 5 | Cumpridas |
| 2 | Cumprida: a lista de hospitais e um andar completo custam uma chamada cada, e um teste conta |
| 4 | Cumprida: `admitPatient` devolve `PatientAdmitted` ou `AdmissionRefused`, com o motivo. Bloquear e desbloquear seguem o mesmo modelo. Nenhuma mudança é repetida pelo gateway |
| 3 | Pendente, antes de publicar. Repetir um campo com apelidos já não repete a chamada ao serviço, mas pedir muitos andares diferentes em uma consulta ainda faz uma chamada para cada um |

### Só JSON

O gateway aceita apenas `application/json`. Um formulário em outro site consegue enviar dados para um endereço local sem o navegador pedir permissão, e assim internaria um paciente. Com JSON, o navegador pergunta antes e o gateway não autoriza.

### Tipos da web

Por enquanto, os tipos da web são escritos à mão, porque há poucas consultas. O risco é a web e o esquema ficarem diferentes sem aviso. Gerar os tipos do esquema volta a valer a pena quando as consultas crescerem.

## Quando rever

- Se quase toda consulta usar um serviço só.
- Se o gateway começar a decidir regras do leito.
