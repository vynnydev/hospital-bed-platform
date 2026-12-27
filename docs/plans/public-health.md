# Filas do SUS: problemas e o que o sistema pode fazer

> Situação: ideias desenhadas em protótipo em dezembro de 2026, com pessoas e números inventados.
> Protótipo: `docs/prototypes/queue.html`. Nenhuma integração com sistemas do SUS existe hoje.

![Fila em 3D, vagas da semana e ordem explicada](../images/queue.png)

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

## Regras

1. Recusar uma vaga ou não atender o telefone não tira a pessoa do lugar.
2. O sistema nunca calcula prioridade clínica, nem por IA.
3. A tela usa o número do pedido, sem nome nem documento.
4. Ninguém sai da fila sem a conferência de uma pessoa.

## A conta da fila

`semanas = pessoas na fila ÷ (vagas × (1 − faltas × (1 − reaproveitamento)) − pedidos novos)`

Se o resultado da parte de baixo for zero ou negativo, a fila não diminui. A conta ignora prioridade, férias e variação de vagas.

## Antes de usar de verdade

- Conversar com uma equipe de regulação e com usuários.
- Conferir como integrar com os sistemas oficiais e quem pode ver cada dado.
- Conferir a LGPD para dados de saúde e a política atual do WhatsApp.
- Medir faltas antes e depois, na mesma unidade.
