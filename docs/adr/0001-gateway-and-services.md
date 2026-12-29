# 0001. Gateway e serviços separados por transação

- **Situação:** aceita em 26/12/2026, revista em 27/12/2026. Em 29/12/2026, a rota de ambulâncias saiu da lista: falta entender como seria
- **Substitui:** a escolha inicial de um monólito modular
- **Complementada por:** [0002](0002-graphql-gateway.md), que define a tecnologia do gateway, e [0010](0010-aws-services-by-need.md), com os serviços da AWS e os eventos

## Contexto

A plataforma terá leitos, internações, transferências, limpeza, auditoria e, depois, avisos e IA. Ela também serve para estudar uma arquitetura de serviços. A regra mais importante é que um leito nunca tenha dois pacientes, mesmo com pedidos ao mesmo tempo.

## Decisão

1. A web fala só com o **gateway**.
2. O gateway encaminha cada rota ao serviço dono dela. Não tem regra de negócio nem banco.
3. **O que muda na mesma transação fica no mesmo serviço.** Leitos, internações, transferências, limpeza e histórico do leito ficam no `bed-service`.
4. Um serviço novo nasce junto com a primeira funcionalidade dele, com dados próprios.

| Serviço | Dados | Quando |
|---|---|---|
| `gateway` | Nenhum | Agora |
| `bed-service` | Leitos, internações, transferências, limpeza e histórico do leito | Agora |
| `notification-service` e `analytics-service` | Avisos e WhatsApp; indicadores e previsão | Fases 2 e 3 |
| `audit-service` | Histórico reunido, só com inclusão | Quando mais de um serviço tiver histórico para guardar |
| `network-service` | Unidades, dados abertos e pedidos de vaga entre hospitais | Fase 2b |
| `assistant-service` | Nenhum: consulta os outros, só leitura | Fase 3 |
| `queue-service` | Filas do SUS | Fase 5 |
| `care-service` | Consultas, exames, receitas e telemedicina | Fase 5 |
| `inventory-service` e `billing-service` | Farmácia e estoque; [contas, glosas e custos](../plans/finance.md) | Fase 5, um por vez |
| `staffing-service` | Escala da equipe | Fase 5, só ideia |
| `clinical-ai-service` | Biblioteca de protocolos e decisões dos estudos [médico](../plans/clinical-ai.md) e [de enfermagem](../plans/nursing-care.md), em dois módulos, sem acesso ao banco dos leitos | Estudo, depois da fase 1 |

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
- A tarefa de limpeza e o histórico são gravados **na mesma transação** da mudança do leito. Se um deles falhar, a mudança não acontece.
- Quando houver outro serviço interessado, como o de avisos, o `bed-service` grava também um **evento nessa transação**, e o outro serviço o recebe depois.
- O gateway não repete chamadas sozinho: repetir uma escrita poderia internar duas vezes.
- Avisos e indicadores vão receber eventos. O estado do leito pode levar um instante para chegar a eles.
- O gateway ainda não confere quem é o usuário. Isso entra com o login, na fase 2.

## Revisão de 27/12/2026: a limpeza fica no `bed-service`

- **Antes:** a limpeza nasceria como `housekeeping-service`, e o histórico, como `audit-service`.
- **Problema:** cada passo da limpeza também muda o estado do leito. Em dois serviços, um leito poderia ficar "em limpeza" sem tarefa, ou com a tarefa concluída e o leito parado. O histórico tem o mesmo problema: sem ele, a mudança do leito não pode acontecer.
- **Agora:** os dois são módulos do `bed-service`.
- **O que perdemos:** a limpeza não pode ser publicada nem crescer sozinha, e o estudo de eventos entre serviços fica para a fase 2, com os avisos.
- **Quando separar a limpeza:** se ela passar a cuidar de tarefas sem relação com leitos, como áreas comuns e escala da equipe.

## Quando rever

- Se o gateway ganhar regra de negócio.
- Se dois serviços precisarem mudar juntos em quase toda entrega.
- Se a máquina de desenvolvimento não aguentar os serviços ligados.
