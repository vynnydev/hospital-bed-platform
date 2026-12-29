# Custo e suporte do software

> Situação: planejado em 29 de dezembro de 2026, com tela em protótipo. Nenhum recurso de nuvem ou agente foi criado.
> É para quem desenvolve, não para o hospital. Custos do hospital: [finance.md](finance.md).
> Preços conferidos em 29/12/2026. Conferir de novo antes de criar.

Protótipo: `docs/prototypes/platform.html`, a "Central da plataforma". Só o perfil de quem desenvolve abre.

![Controle de gasto e suporte com aprovação](../diagrams/architecture/platform-operations.png)

## 1. A escolha

**Um misto pequeno:** uma tela para acompanhar o software e um suporte que investiga sozinho, mas só muda algo com aprovação.

| Opção | Ganho | Problema | Decisão |
|---|---|---|---|
| Plataforma completa para desenvolvedores, com catálogo e criação de ambientes | Padroniza o trabalho de vários times | Vira um segundo produto para manter, e hoje há uma pessoa | Não agora |
| Suporte totalmente autônomo | Resposta rápida | Um erro do agente mexe em produção sem ninguém ver | Não |
| **Misto** | Uma tela só, com decisão humana | Ainda depende de alguém disponível | **Sim** |

**Rever quando** houver três ou mais pessoas desenvolvendo, ou quando criar um serviço novo tomar mais tempo que a primeira funcionalidade dele. A tela mede o software e as entregas. Nunca a produtividade de cada pessoa.

## 2. Controle de gasto

| Passo | Como |
|---|---|
| Estimar | Preço oficial, antes de criar |
| Aprovar | Uma pessoa confirma o valor |
| Criar | Terraform, com as etiquetas `project`, `environment`, `module` e `managed-by` |
| Medir | [AWS Budgets](https://aws.amazon.com/aws-cost-management/aws-budgets/pricing/) avisa sem custo. O [Cost Explorer](https://aws.amazon.com/aws-cost-management/aws-cost-explorer/pricing/) cobra US$ 0,01 por pedido à API, e uma resposta longa pode exigir vários: ler uma vez ao dia e guardar |
| Desligar | No fim da demonstração e de novo toda noite, com EventBridge Scheduler |
| Destruir | `terraform destroy`, no mesmo dia. O alerta fica em uma parte separada e não é apagado |
| Comparar | Real contra estimado, por demonstração e por laboratório |

- As etiquetas precisam ser [ativadas na área de custos](https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/cost-alloc-tags.html) e levam até 24 horas para aparecer. Nenhuma leva dado pessoal.
- O aviso de gasto [chega horas depois](https://docs.aws.amazon.com/cost-management/latest/userguide/bcm-lite-use-budget.html): não protege uma demonstração curta. O desligamento marcado é a proteção principal, e o aviso é a segunda.
- O aviso não bloqueia nada. O [limite que para tudo](https://docs.aws.amazon.com/accounts/latest/reference/create-spend-limit.html) começa em US$ 20.
- A [detecção de anomalia de custo](https://docs.aws.amazon.com/cost-management/latest/userguide/bcm-lite-cost-management.html) não existe no tipo de conta que vamos usar.
- **Desligar não é destruir:** o [disco do banco continua cobrando](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_StopInstance.html), e o banco parado volta sozinho depois de sete dias. Balanceador e segredo também cobram até a destruição [I].

## 3. Suporte em quatro níveis

| Nível | O que faz | Quando |
|---|---|---|
| 1. Alarme e roteiro | Avisa e mostra os passos do problema conhecido | Com a primeira demonstração |
| 2. Investigação | Lê registros, medidas e versões, e explica a causa com evidência | Depois de haver problemas reais para testar |
| 3. Proposta | Abre um PR. Uma pessoa aprova, e a esteira publica | Só se o nível 2 acertar no teste |
| 4. Ação sozinha | Apenas desligar o que é de demonstração, na hora marcada | Já no começo: é regra, sem IA |

### Travas

- O agente não vê dado de paciente, não muda o banco, não publica, não apaga e não cria recurso pago.
- Texto vindo de um registro é dado, nunca instrução.
- Toda proposta mostra evidência, risco e como voltar atrás. Sem evidência, ele diz que não sabe.
- Há um botão para desligar. Os alarmes continuam funcionando sem ele.
- Cada proposta e cada decisão ficam registradas.

### Como saber se presta

Vinte falhas provocadas de propósito, com a causa conhecida. O agente é comparado com o roteiro escrito. Entra só se acertar mais causas, sem nenhuma proposta perigosa.

### Pronto ou feito em casa

O [AWS DevOps Agent](https://aws.amazon.com/devops-agent/pricing/) investiga incidentes e existe em [Ohio](https://docs.aws.amazon.com/devopsagent/latest/userguide/about-aws-devops-agent-supported-regions.html). Custa US$ 0,0083 por segundo de trabalho, perto de US$ 30 por hora, com um período de teste gratuito. Serve para comparar durante esse teste, não para ficar ligado em um projeto pessoal.

## 4. Ordem

1. Alerta de gasto, etiquetas e desligamento marcado, **antes do primeiro recurso pago**.
2. Alarmes e roteiros, com a primeira demonstração.
3. A central lendo dados reais do GitHub e da AWS, só leitura.
4. O teste das vinte falhas e, se passar, o agente.
