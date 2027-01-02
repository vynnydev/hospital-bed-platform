# 0010. Serviços da AWS escolhidos pela necessidade

- **Situação:** aceita em 28/12/2026. **Nenhum recurso foi criado.**
- **Vale para:** as fases 2 a 5. A fase 1 roda só na máquina local
- **Complementada por:** [0011](0011-web-hosting.md), que define a hospedagem da web, e [0012](0012-microfrontends.md), que divide a web em microfrontends

## Contexto

O projeto também serve para estudar a AWS, com pouco dinheiro e uma pessoa. O risco é escolher um serviço por curiosidade e pagar por ele todos os meses, ou enfraquecer a regra de um paciente por leito.

## Decisão

![Serviços planejados na AWS, por função](../diagrams/architecture/aws-target.png)

| Necessidade | Serviço | Quando |
|---|---|---|
| Leitos, internações e histórico | RDS para PostgreSQL 18, o mesmo banco da máquina local | Fase 4 |
| Gateway e `bed-service`, sempre prontos | ECS com Fargate | Fase 4 |
| Comunicação entre serviços | EventBridge e uma fila SQS por interessado | Fase 2 |
| Tarefas com horário e por evento | EventBridge Scheduler e Lambda | Fase 2 |
| Preferências e entregas de avisos | DynamoDB | Fase 2 |
| Assistente AIDA, só leitura | Bedrock | Fase 3 |
| Busca em protocolos | pgvector, no próprio PostgreSQL | Estudos de IA |
| Ler a embalagem do remédio por foto | Rekognition, comparado com o Bedrock | Fase 5 |
| Ler documento, voz e tradução | Textract, Transcribe e Translate, comparados com um caminho mais simples | Em estudo |
| Narração de vídeo e modelo próprio | Polly e SageMaker AI | Em estudo |
| Aviso e medida de gasto | [AWS Budgets, Cost Explorer e etiquetas](../plans/platform-operations.md) | Antes do primeiro recurso |
| Alarme de falha | CloudWatch e SNS | Fase 4 |
| Contas e custos do hospital | [`billing-service`](../plans/finance.md), com banco próprio na mesma instância do RDS | Fase 5 |
| Volume grande de histórico | S3, Glue com PySpark e Athena | Laboratório, depois da fase 1 |

## Eventos entre serviços

![Do leito ao aviso, sem perder a mensagem](../diagrams/architecture/event-delivery.png)

- O evento é gravado **na mesma transação** da mudança do leito, em uma [caixa de saída](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html).
- Mensagem repetida é ignorada pelo id. Mensagem antiga é descartada pela versão do leito.
- O evento não leva nome nem dado de saúde.
- Reserva vencida continua sendo regra no banco. O agendamento só avisa.

## Alternativas

| Alternativa | Por que não agora | Quando rever |
|---|---|---|
| DynamoDB para os leitos | A regra do leito cruza várias tabelas na mesma transação | Não prevista |
| Aurora Serverless v2 | Custa mais que uma instância pequena sempre ligada | Uso com longas paradas |
| SNS com SQS | Resolve bem. O EventBridge filtra por regras e tem o agendador ao lado | Volume alto |
| Amazon MQ | Serve para levar um RabbitMQ ou ActiveMQ que já existe | Hospital que já use um deles |
| Kafka e Kinesis | Não há fluxo contínuo de dados | Sinais de equipamentos em tempo real |
| EKS | O cluster cobra por hora, mesmo vazio | Estudo de Kubernetes, primeiro na máquina local |
| OpenSearch | Poucos documentos | A busca no PostgreSQL ficar lenta |

## Laboratório de dados

![Histórico, S3, Glue, Athena e a comparação com o PostgreSQL](../diagrams/architecture/data-lab.png)

O volume de um hospital cabe no PostgreSQL. O Spark entra para aprender e medir, não porque o produto precise.

## Consequências

- **Ganho:** cada serviço tem um motivo, e o domínio não depende da AWS.
- **Custo:** eventos trazem atraso, repetição e mais uma parte para vigiar.
- Banco, Fargate e balanceador cobram por hora ligada. Sobem para a demonstração e são destruídos depois.
- Todo recurso nasce no Terraform, com estimativa de custo e aprovação antes.

## Quando rever

- Se o preço ou a disponibilidade mudar na hora de criar.
- Se o teste mostrar que uma peça mais simples resolve.
- Antes de qualquer dado real: região, contrato e LGPD.
