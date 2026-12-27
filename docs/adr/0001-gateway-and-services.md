# 0001. Gateway e serviços separados por transação

- **Situação:** aceita em 26/12/2026
- **Substitui:** a escolha inicial de um monólito modular
- **Complementada por:** [0002](0002-graphql-gateway.md), que define a tecnologia do gateway

## Contexto

A plataforma terá leitos, internações, transferências, limpeza, auditoria e, depois, avisos e IA. Ela também serve para estudar uma arquitetura de serviços. A regra mais importante é que um leito nunca tenha dois pacientes, mesmo com pedidos ao mesmo tempo.

## Decisão

1. A web fala só com o **gateway**.
2. O gateway encaminha cada rota ao serviço dono dela. Não tem regra de negócio nem banco.
3. **O que muda na mesma transação fica no mesmo serviço.** Leitos, internações e transferências ficam no `bed-service`.
4. Um serviço novo nasce junto com a primeira funcionalidade dele, com dados próprios.

| Serviço | Dados | Quando |
|---|---|---|
| `gateway` | Nenhum | Agora |
| `bed-service` | Leitos, internações e transferências | Agora |
| `housekeeping-service` | Tarefas de limpeza | Em `feat/discharge-and-cleaning` |
| `audit-service` | Histórico, só com inclusão | Quando houver eventos para guardar |
| `notification-service` e `analytics-service` | Avisos; indicadores | Fase 2 |
| `assistant-service` | Nenhum: consulta os outros, só leitura | Fase 3 |
| `ambulance-service`, `staffing-service` e `inventory-service` | Rotas; escala; equipamentos | Fase 5, um por vez |

Desenho: [services.png](../diagrams/architecture/services.png).

## Alternativas

| Alternativa | Por que não |
|---|---|
| Monólito modular | Mais simples e suficiente para um hospital, mas não exercita gateway, falha parcial e contratos entre serviços |
| Um serviço por módulo desde já | Internar um paciente mudaria dois bancos. A garantia de um paciente por leito passaria a depender de coordenação entre serviços |
| Web falando com cada serviço | Endereços, segurança e erros espalhados pela tela |

## Consequências

- **Ganho:** um só endereço para a web, falhas tratadas em um lugar e serviços que evoluem separados.
- **Custo:** mais processos na máquina, uma chamada de rede a mais e erros novos, como serviço fora do ar.
- Criar a tarefa de limpeza e gravar a auditoria deixam de ser escritas diretas. O `bed-service` grava um **evento na mesma transação** da mudança do leito, e os outros serviços o recebem depois. Se o evento não puder ser gravado, a mudança não acontece.
- O gateway não repete chamadas sozinho: repetir uma escrita poderia internar duas vezes.
- Entre serviços, a limpeza e a auditoria vão receber eventos. O estado do leito pode levar um instante para chegar a eles.
- O gateway ainda não confere quem é o usuário. Isso entra com o login, na fase 2.

## Quando rever

- Se o gateway ganhar regra de negócio.
- Se dois serviços precisarem mudar juntos em quase toda entrega.
- Se a máquina de desenvolvimento não aguentar os serviços ligados.
