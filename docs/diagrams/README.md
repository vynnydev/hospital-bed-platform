# Diagramas

Cada diagrama tem dois arquivos com o mesmo nome: `.drawio` (editável) e `.png` (exportado). Mudou um, exporte o outro.

**Situação:** *hoje* mostra o que já funciona, e *planejado* mostra o que foi decidido, mas ainda não existe.

## Arquitetura

| Diagrama | O que mostra | Situação | Explicação |
|---|---|---|---|
| [Serviços de hoje](architecture/current-services.png) | Web, gateway, serviço de leitos e banco | Hoje | [ADR 0001](../adr/0001-gateway-and-services.md) |
| [Microfrontends](architecture/microfrontends.png) | A casca da web, os aplicativos de hoje e os planejados, por fase | Hoje e planejado | [ADR 0012](../adr/0012-microfrontends.md) |
| [Teste do produto inteiro](architecture/ci-whole-product.png) | O que o GitHub liga e confere em cada PR | Hoje | [Esteira de entrega](../plans/delivery-pipeline.md) |
| [Todos os serviços](architecture/services.png) | Serviços por fase, da 1 à 5. A 4 é a nuvem | Hoje e planejado | [ADR 0001](../adr/0001-gateway-and-services.md) |
| [Alvo na AWS](architecture/aws-target.png) | O que cada serviço da AWS faria | Planejado | [ADR 0010](../adr/0010-aws-services-by-need.md) |
| [Entrega de eventos](architecture/event-delivery.png) | Como um aviso sai do leito sem se perder | Planejado | [ADR 0010](../adr/0010-aws-services-by-need.md) |
| [Laboratório de dados](architecture/data-lab.png) | Do histórico dos leitos aos indicadores | Planejado | [ADR 0010](../adr/0010-aws-services-by-need.md) |
| [Financeiro](architecture/finance-flow.png) | Do leito à conta, e da conta ao custo | Planejado | [Financeiro](../plans/finance.md) |
| [Custo e suporte do software](architecture/platform-operations.png) | Controle de gasto e suporte com aprovação | Planejado | [Operação](../plans/platform-operations.md) |
| [Teste da IA de enfermagem](architecture/nursing-ai-test.png) | Como escolher o caminho da IA | Planejado | [Guia de cuidado](../plans/nursing-care.md) |

## Fluxos (BPMN)

O ciclo do leito está em construção: a internação já funciona, e o resto entra aos poucos.

| Diagrama | O que mostra | Explicação |
|---|---|---|
| [Ciclo do leito](bpmn/bed-cycle.png) | Do pedido ao leito livre de novo | [Regras do leito](../domain/bed-states.md) |
| [Problemas no ciclo](bpmn/bed-cycle-problems.png) | O que pode dar errado | [Regras do leito](../domain/bed-states.md) |
| [Transferência](bpmn/bed-transfer.png) | Troca de leito no mesmo hospital | [Regras do leito](../domain/bed-states.md) |
| [Alta com pendências](bpmn/planned-discharge.png) | O que falta para o paciente sair | [Regras do leito](../domain/bed-states.md) |
| [Vaga entre hospitais](bpmn/inter-hospital-request.png) | Pedido de vaga em outra unidade | [Casos de uso](../domain/use-cases.md) |
| [Fila do SUS](bpmn/sus-queue-offer.png) | A vaga que volta e vai para a próxima pessoa | [Filas do SUS](../plans/public-health.md) |
| [Conta da internação](bpmn/billing-cycle.png) | Da entrada ao pagamento | [Financeiro](../plans/finance.md) |
| [Estudo de IA clínica](bpmn/clinical-ai-review.png) | Opções, com decisão do médico | [IA clínica](../plans/clinical-ai.md) |
| [Guia de cuidado](bpmn/nursing-care-guide.png) | O enfermeiro decide, e o sistema mostra como fazer | [Guia de cuidado](../plans/nursing-care.md) |
