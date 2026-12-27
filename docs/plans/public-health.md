# Filas do SUS: problemas e o que o sistema pode fazer

> Situação: ideias desenhadas em protótipo em dezembro de 2026, com pessoas e números inventados.
> Protótipo: `docs/prototypes/queue.html`. Nenhuma integração com sistemas do SUS existe hoje.

![Fila em 3D, vagas da semana e ordem explicada](../images/queue.png)

## Onde as filas existem

No protótipo, só hospital público tem filas do SUS. Isso inclui o hospital público administrado por uma entidade privada: [a gestão passa à entidade, mas o Estado continua responsável](https://portal.tcu.gov.br/data/files/9D/D2/37/ED/2BC75610C3630256E18818A8/Contrato%20de%20Gestao%20-%20Rafael%20Encinas.pdf).

Decidido em 27 de dezembro de 2026: um hospital particular pode ter **leitos contratados pelo SUS**, identificados como tal. A [Lei 8.080/1990, art. 24](https://www2.camara.leg.br/legin/fed/lei/1990/lei-8080-19-setembro-1990-365093-normaatualizada-pl.html), permite essa contratação. A fila continua com o gestor público, que encaminha o paciente. O protótipo ainda não mostra esse caso. Detalhes em [dúvidas respondidas](../research/questions-and-answers.md).

## Problemas, com fonte

| Problema | O que diz a fonte |
|---|---|
| Vagas perdidas por falta | O governo de Goiás informa [média de 26% de faltas](https://goias.gov.br/governo-lanca-canal-de-confirmacao-de-consultas-e-exames-pelo-whatsapp/) em consultas e exames agendados |
| Sistemas que não conversam | O TCU apontou [falta de integração dos sistemas que deveriam gerenciar as filas](https://portal.tcu.gov.br/imprensa/noticias/tcu-avalia-programa-agora-tem-especialistas-do-ministerio-da-saude) em um programa federal (Acórdão 1622/2026) |
| Prazo no câncer | A lei prevê exames em até [30 dias](https://www2.camara.leg.br/legin/fed/lei/2019/lei-13896-30-outubro-2019-789326-norma-pl.html), quando essa é a principal suspeita, e primeiro tratamento em até [60 dias](https://www2.camara.leg.br/legin/fed/lei/2012/lei-12732-22-novembro-2012-774660-publicacaooriginal-138184-pl.html) após o laudo |
| Falta de informação e distância | Hipótese nossa, a confirmar com usuários e equipes |
| Cadastro repetido ou desatualizado | Hipótese nossa, a confirmar com equipes de regulação |

## O que foi desenhado

| Ideia | Como funciona | Limite |
|---|---|---|
| Vaga que volta | Quem não pode ir libera a vaga, e ela é oferecida à próxima pessoa da ordem | Não cria vagas novas |
| Ordem explicada | Cada oferta mostra o motivo: prioridade, dias de espera e bairro | A prioridade vem da equipe de saúde |
| Minha posição | O cidadão consulta pelo número do pedido e recebe uma estimativa | A estimativa é uma conta simples e pode mudar |
| Aviso sem celular | WhatsApp, ligação ou agente de saúde | Precisa de equipe para ligar e visitar |
| Prazos da lei | Lista os pedidos perto de vencer | Avisa, mas não resolve a falta de vaga |
| Cadastros para conferir | Aponta pedido repetido ou telefone antigo | Uma pessoa decide antes de mudar a fila |
| Quanto tempo a fila leva | Compara a vaga perdida com a vaga oferecida de novo | Usa vagas e pedidos simulados |

![Fluxo da vaga liberada até a próxima pessoa da ordem](../diagrams/bpmn/sus-queue-offer.png)

## Regras

1. As filas do SUS aparecem só em hospital público, também quando a gestão é privada. O particular com leitos contratados recebe pedidos da regulação, mas não administra a fila.
2. Recusar uma vaga ou não atender o telefone não tira a pessoa do lugar.
3. O sistema nunca calcula prioridade clínica, nem por IA.
4. A tela usa o número do pedido, sem nome nem documento.
5. Ninguém sai da fila sem a conferência de uma pessoa.

## A conta da fila

`semanas = pessoas na fila ÷ (vagas × (1 − faltas × (1 − reaproveitamento)) − pedidos novos)`

Se o resultado da parte de baixo for zero ou negativo, a fila não diminui. A conta ignora prioridade, férias e variação de vagas.

## Dados e integrações

Conferido em 27 de dezembro de 2026.

| Fonte | O que oferece | Situação |
|---|---|---|
| [Dados abertos do Ministério da Saúde](https://apidadosabertos.saude.gov.br/v1/) | Cadastro de hospitais, natureza pública ou privada, localização e total de leitos, inclusive do SUS | Testada: respondeu sem chave. Não tem fila nem paciente. Falta ler os termos de uso |
| [CROSS, São Paulo](https://rota.sp.gov.br/wps/portal/integrador/catalogoApis/API/cdesp-catalogos-ses-cross) | Regulação de vagas no estado | Aparece no catálogo de APIs do estado, mas a página não abriu. Acesso e funções não confirmados |
| [SISREG](https://webatendimento.saude.gov.br/faq/sisreg) | Regulação usada por estados e municípios | Tem API, restrita às Secretarias de Saúde. Está sendo trocado pelo e-SUS Regulação |
| [RNDS](https://rnds-guia.saude.gov.br/docs/rnds/tools/api/) | Troca de dados clínicos em FHIR | Pede credenciamento de estabelecimento de saúde e certificado digital |

Detalhes e outras fontes: [estudo de tecnologia para hospitais](../research/hospital-technology-study.md).

Primeiro passo possível: o gateway buscar o cadastro aberto de hospitais e guardar uma cópia. Filas reais dependem de um órgão ou hospital parceiro.

## Antes de usar de verdade

- Conversar com uma equipe de regulação e com usuários.
- Conferir como integrar com os sistemas oficiais e quem pode ver cada dado.
- Conferir a LGPD para dados de saúde e a política atual do WhatsApp.
- Medir faltas antes e depois, na mesma unidade.
