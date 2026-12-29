# Financeiro e custos do hospital

> Situação: planejado em 29 de dezembro de 2026, com telas em protótipo. Nada disto está no código do produto.
> Legenda: **[C]** lido na fonte · **[I]** conclusão nossa · **[?]** a confirmar.
> Custo do próprio software: [platform-operations.md](platform-operations.md).

Protótipo: `docs/prototypes/clinic.html#finance`, com quatro partes: Mês, Contas, Custos e Tecnologia.

## 1. Para que serve

- **Receber pelo que foi feito:** a conta nasce do histórico do leito, sem digitar as diárias de novo.
- **Perder menos por erro:** a tela mostra o que falta antes de enviar e registra cada recusa.
- **Saber quanto custa:** custo por área, por diária e do leito parado, comparado com o orçamento.

## 2. Como funciona

![Do leito à conta, e da conta ao custo](../diagrams/architecture/finance-flow.png)

![Conta da internação, da entrada ao pagamento](../diagrams/bpmn/billing-cycle.png)

| Quem paga | O que o sistema faz | Limite |
|---|---|---|
| Plano de saúde | Prepara a conta e acompanha a glosa, com o [padrão TISS](https://www.gov.br/ans/pt-br/assuntos/prestadores/padrao-para-troca-de-informacao-de-saude-suplementar-2013-tiss/padrao-tiss-novembro-2026) como modelo | Envio simulado até haver um parceiro |
| SUS | Prepara um registro com dados fictícios | Sem envio. Os prazos do [manual do SIH/SUS](https://bvsms.saude.gov.br/bvs/publicacoes/manual_tecnico_sistema_informacao_hospitalar_sus.pdf) precisam ser conferidos na versão vigente [?] |
| Particular | Gera a cobrança em uma empresa de pagamento | Nenhum número de cartão passa pelo sistema |

**Glosa** é o valor que o plano não aceitou pagar. A [Resolução Normativa ANS 503/2022](https://www.legisweb.com.br/legislacao/?id=429858) manda o contrato definir os prazos de contestação e de resposta, que devem ser iguais, e proíbe regra que impeça o hospital de contestar, quando ele fatura no padrão TISS [C]. Por isso o prazo é configurado por contrato, e não fixo no código. A ANS discute mudar essa norma: conferir antes de construir [?].

## 3. Custos do hospital

É a ideia de [FinOps](https://www.finops.org/framework/phases/), usada na gestão da nuvem, aplicada ao hospital: **ver, melhorar e acompanhar** [I].

| Medida | Conta |
|---|---|
| Custo por diária | Custo da área no mês, dividido pelas diárias |
| Uso do orçamento | Custo da área, dividido pelo orçamento |
| Leito parado | Trocas de paciente × horas de espera × custo fixo por hora |
| Tecnologia por internação | Custo do sistema na unidade, dividido pelas internações |

- O leito parado mostra custo fixo sem uso. Reduzir a espera só vira resultado se houver paciente aguardando.
- O custo da nuvem vem repartido por módulo. Sem etiqueta, o gasto aparece como "não repartido", em vez de ser adivinhado.

## 4. Regras

1. **Custo nunca decide cuidado.** Nenhuma tela usa custo ou forma de pagamento para indicar alta, internação, ordem na fila ou limpeza mais curta.
2. **O leito não espera a conta.** Se o financeiro parar, internar e dar alta continuam funcionando.
3. O financeiro vê itens e valores. Não abre exame, laudo nem receita.
4. Conta fechada não muda. Um erro vira um novo lançamento, com motivo e responsável.
5. Valor é guardado em centavos inteiros. Dividir e somar de volta tem de dar o mesmo total.
6. O mesmo evento recebido duas vezes não cobra duas diárias.
7. Só valores, contas e pacientes fictícios.

## 5. Arquitetura

- **`billing-service`**, com banco próprio, recebe eventos do `bed-service`. É um serviço separado porque a conta muda depois do leito, nunca na mesma transação ([decisão 0001](../adr/0001-gateway-and-services.md)).
- **Na demonstração:** outro banco lógico na mesma instância do RDS, para não pagar uma segunda.
- **Serviços da AWS:** ECS, RDS, EventBridge, SQS e S3 para anexos. Secrets Manager e Lambda só com um parceiro.
- **Custo da complexidade:** a conta pode aparecer alguns instantes depois da mudança do leito.

| Alternativa | Por que não |
|---|---|
| Módulo dentro do `bed-service` | Mais simples, mas uma falha na conta poderia parar uma internação, e o financeiro teria acesso ao banco dos leitos |
| Comprar um sistema de faturamento | É o caminho certo para um hospital real. Aqui o objetivo é estudar e mostrar a integração |

## 6. Ordem

| Passo | Entrega | Pronto quando |
|---|---|---|
| 1 | Quem paga o leito (OPS-10), na fase 2 | Cada internação tem um pagador |
| 2 | Conta aberta por eventos | Reenviar os mesmos eventos não muda o total |
| 3 | Conferência, envio simulado, glosa e pagamento | O total recebido, perdido e em aberto fecha com o enviado |
| 4 | Custos e orçamento por área | A soma das áreas é igual ao total do mês |
| 5 | Particular em ambiente de teste de uma empresa de pagamento | Aviso repetido não registra dois pagamentos |

É o **primeiro módulo da fase 5**. Não passa na frente do ciclo do leito nem do login: sem os dois, a conta não tem dado confiável nem controle de acesso.

## 7. Quando não usar

- Como contabilidade oficial, emissão de nota fiscal ou folha de pagamento.
- Com conta ou paciente real, antes de revisão de uma pessoa do faturamento, contábil e jurídica.
