# Planejamento e evidências

> Situação: aprovado em 27 de dezembro de 2026. Reúne o que foi decidido, por quê e em que ordem será feito.
> Legenda: **[C]** lido na fonte citada · **[I]** conclusão nossa · **[?]** a confirmar.
> Lista do que cada pessoa pode fazer: [casos de uso](../domain/use-cases.md).

## Índice

1. [Objetivo](#1-objetivo)
2. [Onde estamos](#2-onde-estamos)
3. [Problemas e evidências](#3-problemas-e-evidências)
4. [Decisões](#4-decisões)
5. [Ordem de construção](#5-ordem-de-construção)
6. [Evidências por entrega](#6-evidências-por-entrega)
7. [IA clínica](#7-ia-clínica)
8. [Dados e integrações](#8-dados-e-integrações)
9. [Normas que afetam o projeto](#9-normas-que-afetam-o-projeto)
10. [Riscos](#10-riscos)
11. [O que falta confirmar](#11-o-que-falta-confirmar)
12. [Documentos de detalhe](#12-documentos-de-detalhe)

## 1. Objetivo

Mostrar, a qualquer momento, a situação de cada leito, há quanto tempo ele está nela e quem é o próximo a agir.

- **Para quem:** hospitais do SUS e particulares. Clínicas vêm depois.
- **Primeiro resultado:** um leito controlado do pedido até ficar livre de novo, com histórico.
- **Prova principal:** 50 pedidos simultâneos pelo mesmo leito geram exatamente 1 ocupação.
- **Limite:** é um projeto de estudo, com pacientes fictícios. Não está pronto para uso em hospital.

## 2. Onde estamos

| Parte | Situação |
|---|---|
| Gateway GraphQL, serviço de leitos, web, banco local e CI | Prontos |
| Regras do leito, glossário, fluxos e decisões de arquitetura | Escritos |
| Mapa de leitos em 2D | Funciona com os dados do banco |
| Mapa em 3D, ficha, painel, cidade, filas, clínica e telemedicina | Protótipos com dados simulados |
| Cadastro de andar, área, quarto e leito | Funciona no serviço de leitos, ainda sem tela |
| Internação | Funciona no mapa, com alertas de compatibilidade e a prova dos 50 pedidos |
| Fila de limpeza | Iniciar e concluir na página da limpeza. Liberar e reprovar no mapa |
| Bloqueio de leito | Bloquear e desbloquear no mapa, com motivo |
| Alta prevista, alta e saída | Funcionam no mapa. A saída manda o leito para a limpeza |
| Reserva e transferência no mesmo hospital | Funcionam nos serviços, ainda sem tela |
| Consulta do histórico | A fazer, na fase 1. Ele já é gravado a cada ação |

## 3. Problemas e evidências

| Problema | Evidência | O que a plataforma faz |
|---|---|---|
| Sistemas que não conversam | Em São Paulo, [30 de 31 cidades com sistema próprio](https://www.tce.sp.gov.br/6524-fila-por-consultas-sus-estadual-sobe-28-sp-e-chega-165-milhao-pedidos-aponta-tce) não têm integração automática com o SIRESP [C] | Segue os padrões oficiais desde o começo |
| Pedido urgente sem resposta no prazo | Na mesma auditoria, pedidos com prazo de 30 minutos levaram 2,4 horas, em média [C] | Pedido de vaga com prazo, resposta e motivo |
| Fila sem transparência | 45 de 51 cidades não divulgam a ordem em canal de fácil acesso [C, mesma fonte] | Posição consultada pelo número do pedido |
| Faltas | 21,6% nas dez especialidades mais procuradas [C, mesma fonte] | Confirmação e reaproveitamento da vaga |
| Leito parado entre dois pacientes | O [manual do Ministério](https://www.cosemssp.org.br/wp-content/uploads/2021/04/Manual_NIR.pdf) recomenda medir a alta e a higienização, para aumentar a oferta de leitos [C] | Horário e responsável em cada etapa |
| Conta e autorização no particular | Hospitais da Anahp [recebem em 73,84 dias](https://medicinasa.com.br/anahp-10-observatorio/), em média, e pagam fornecedores em 48,38 [C] | Quem paga o leito e pendências, na fase 2 |

O governo de São Paulo [contesta parte da auditoria](https://agoralitoral.com.br/2026/12/14/tarcisio-contesta-auditoria-do-tce-e-diz-que-filas-do-sus-cairam/) e afirma que as filas caíram.

## 4. Decisões

### Produto

| Decisão | Motivo |
|---|---|
| Começar pelo ciclo do leito, não por IA nem painel | Sem registro correto, painel e previsão mostram dado errado [I] |
| Filas do SUS só em hospital público, mesmo com gestão privada | A fila pertence ao gestor do SUS |
| Particular pode ter leitos contratados pelo SUS, identificados | [Constituição, art. 199](https://www2.camara.leg.br/legin/fed/consti/1988/constituicao-1988-5-outubro-1988-322142-normaatualizada-pl.html) [C] |
| Tipos de leito: internação, observação e extra | [Portaria 312/2002](https://www.cff.org.br/userfiles/file/portarias/312.pdf) [C] |
| "Desistência do tratamento" como motivo de saída | Mesma portaria [C] |
| O que varia por hospital vira configuração, com padrão nosso | Não achamos norma nacional para esses pontos |
| O que protege o paciente é fixo | Uma ocupação por leito, limpeza e conferência não se desligam |
| A prioridade na fila vem da equipe de saúde, nunca da IA | Decisão clínica |
| Nenhuma tela aponta "o melhor hospital" | Decisão clínica |
| Custo e forma de pagamento nunca decidem cuidado nem prioridade | O financeiro serve para receber e planejar |

### Arquitetura

| Decisão | Motivo | Quando rever |
|---|---|---|
| [Gateway e serviços separados por transação](../adr/0001-gateway-and-services.md) | Leito, internação, transferência, limpeza e histórico mudam juntos | Quando outro módulo tiver função e dados próprios |
| [Gateway em TypeScript com GraphQL](../adr/0002-graphql-gateway.md) | A web pede só o que precisa, em uma chamada | Se houver uma tela só e poucos dados |
| [Ocupação única garantida pelo PostgreSQL](../adr/0005-one-occupancy-guaranteed-by-the-database.md) | A regra vale mesmo com erro no código | Não prevista |
| [Branches curtas e uma esteira única](../adr/0003-delivery-pipeline.md) | Problema aparece antes do merge | Se outra pessoa entrar no projeto |
| Mapa desenhado a partir do cadastro | Leito novo aparece sem mudar código | Se um hospital exigir a planta real |
| [Serviços da AWS escolhidos pela necessidade](../adr/0010-aws-services-by-need.md) | Estudar a nuvem sem pagar pelo que o produto não usa | Na hora de criar, com preço conferido |
| [Web em S3 com CloudFront](../adr/0011-web-hosting.md) | A API não fica aberta à internet antes do login | Quando houver login |
| Nuvem só depois de funcionar na máquina local | Evita custo antes de ter o que mostrar | Na fase 4, com estimativa de custo |

### Dados

- Pacientes, profissionais e hospitais dos protótipos são fictícios.
- Dado público real entra só por hospital, sem pacientes. A ocupação da covid-19 serve apenas para testar a previsão.
- O histórico não é apagado. Um erro é corrigido com um novo registro.

## 5. Ordem de construção

| Fase | Entrega | Pronta quando |
|---|---|---|
| **1. Leitos** | Cadastro, mapa, internação, reserva, transferência, alta, limpeza, bloqueio e histórico | O ciclo completo passa em teste, com a prova dos 50 pedidos |
| **2. Operação** | Login, perfis, alertas, atualização ao vivo, alta prevista com pendências, quem paga o leito e indicadores | Cada perfil só acessa o que precisa, conferido no servidor |
| **2b. Rede de unidades** | Cadastro de hospitais pelos dados abertos e pedido de vaga entre unidades | Todo pedido tem prazo, resposta e motivo |
| **3. IA de gestão** | Assistente só de leitura e previsão de ocupação | A previsão erra menos que a regra simples |
| **4. Nuvem** | AWS com Terraform, testado antes na máquina local, com [alerta de gasto e desligamento marcado](platform-operations.md) | Custo estimado e aprovado antes de criar |
| **5. Depois** | [Financeiro e custos](finance.md) primeiro. Depois, mapa 3D com dados reais do cadastro, filas do SUS e módulos da clínica | Um módulo por vez |
| **Estudo de IA clínica** | Protocolo, próximo exame e opções de tratamento | Condições da seção 7. Começa depois da fase 1 e precisa de um médico |
| **Estudo de enfermagem** | Biblioteca de cuidados, busca com fonte e proposta só ao enfermeiro | Condições de [nursing-care.md](nursing-care.md). Precisa de um enfermeiro |

As dez branches da fase 1 estão em [phase-1-beds.md](phase-1-beds.md). Depois de `feat/patient-admission-screen`, a próxima é a tela do bloqueio, que os serviços já fazem.

## 6. Evidências por entrega

| Entrega | O que sabemos | Força | Como vamos medir |
|---|---|---|---|
| Ciclo do leito e equipe de regulação | Num hospital universitário, [ganho equivalente a 40 leitos por mês](https://pmc.ncbi.nlm.nih.gov/articles/PMC8966057/) | Baixa: um hospital, antes e depois | Tempo entre a saída e a próxima entrada |
| Painel | Tempo de internação: [28 resultados com queda, 10 iguais e 5 com aumento](https://pmc.ncbi.nlm.nih.gov/articles/PMC12296400/) | Média: estudos variados | Uso do painel e tempo por etapa |
| Centro de comando | [Sem mudança significativa](https://pmc.ncbi.nlm.nih.gov/articles/PMC10566538/) no tempo de internação em Bradford | Média: um hospital | Não prometer resultado |
| Alta planejada e processo | Em 142 hospitais, [lotação 44,1% menor](https://doi.org/10.21203/rs.3.rs-10483171/v1) com o Lean. Outro hospital [não melhorou](https://doi.org/10.20944/preprints202303.0215.v2) | Baixa: antes e depois, sem revisão por pares | Alta prevista contra saída real |
| Regulação com telemedicina | [584,8 dias até a consulta, contra 607,0](https://doi.org/10.1177/1357633x20963935) no grupo comparado | Média: 100 mil pacientes | Tempo até a resposta |
| Lembrete por mensagem | Faltas: [8,9% com SMS e 11,9% sem](https://doi.org/10.1111/jgh.15218) | Boa: estudo com sorteio | Taxa de faltas antes e depois |
| Previsão de quem falta | Um teste com ligações [não mudou as faltas](https://pmc.ncbi.nlm.nih.gov/articles/PMC13437018/): 21,9% contra 22,0% | Mista, contra outros estudos | Não construir agora |
| Previsão de ocupação | [Erro de 0,49% a 4,10%](https://pmc.ncbi.nlm.nih.gov/articles/PMC8889525/) em dados passados | Baixa para melhora no fluxo | Erro contra a regra simples |

**Leitura [I]:** a tela ajuda quando o processo muda junto. Por isso cada etapa mostra quem age e há quanto tempo está parada. Nenhum desses números é promessa para esta plataforma.

## 7. IA clínica

**Decisão:** fazer como estudo, em três passos, com pacientes fictícios e em serviço separado.

| Passo | O que faz | Enquadramento na Anvisa [C] |
|---|---|---|
| A. Protocolo | Encontra o trecho e mostra a fonte | Consulta sem dados do paciente: não é dispositivo médico |
| B. Próximo exame | Aponta o exame previsto em protocolo consolidado | Não é dispositivo médico, se seguir só esses protocolos |
| C. Opções de tratamento | Mostra opções, sem dose, para o médico decidir | Dispositivo médico, classe II, III ou IV |

Fonte: [perguntas e respostas da Anvisa](https://www.gov.br/anvisa/pt-br/centraisdeconteudo/publicacoes/produtos-para-a-saude/manuais/p-r-software.pdf).

### Evidências que definiram as travas

| Evidência | Trava |
|---|---|
| Médicos treinados acertaram [73,3% com sugestões erradas e 84,9% com corretas](https://doi.org/10.1056/aioa2501001) | O médico escreve a avaliação dele antes de ver a sugestão |
| Um aviso de confiança por caso [melhorou a nota em 7,6 pontos](https://doi.org/10.64898/2026.06.01.26354596). Ainda sem revisão por pares | Fonte, dados usados e o que falta sempre visíveis |
| Uma IA de exame de olho teve [sensibilidade de 100%](https://doi.org/10.20945/2359-4292-2026-0051) em um uso e [25,7%](https://doi.org/10.1590/1806-9282.20260862) em outro | Uma condição por vez. Fora do protocolo, o sistema não sugere |
| O [CFM](https://sistemas.cfm.org.br/normas/arquivos/resolucoes/BR/2026/2454_2026.pdf) exige registro no prontuário e respeito à recusa do paciente | Autorização antes e registro de cada decisão |

- Uma regra escrita e testada escolhe as opções. A IA só localiza e resume o trecho.
- Pacientes reais só com regularização ou pesquisa clínica aprovada. A exceção para software próprio do serviço de saúde é limitada.
- Análise de imagem fica para um estudo próprio.

Detalhes, travas e testes: [clinical-ai.md](clinical-ai.md).

## 8. Dados e integrações

| Fonte | Situação em 27 de dezembro de 2026 | Uso |
|---|---|---|
| [Dados abertos do Ministério da Saúde](https://apidadosabertos.saude.gov.br/v1/) | Respondeu sem chave [C]. Falta ler os termos de uso [?] | Cadastro de hospitais, com cópia local |
| [Modelo RIRA](https://fhir.saude.gov.br/rira/pt-BR/) | Pacote público, com exemplos [C] | Registro sintético, validado na máquina |
| [RNDS](https://fhir.saude.gov.br/pt-BR/credenciamento.html) | Exige estabelecimento de saúde e certificado [C] | Só com parceiro |
| [SISREG](https://webatendimento.saude.gov.br/faq/sisreg) | API restrita às Secretarias de Saúde [C] | Só com parceiro |
| CROSS e SIRESP | API aberta não encontrada [?] | Só com parceiro |
| [TISS](https://www.gov.br/ans/pt-br/assuntos/prestadores/padrao-para-troca-de-informacao-de-saude-suplementar-2013-tiss/padrao-tiss-novembro-2026) | Padrão público dos planos de saúde [C] | Aviso de internação e alta, depois da fase 2 |

## 9. Normas que afetam o projeto

| Assunto | Regra |
|---|---|
| Emergência | Permanência de [até 24 horas](https://sistemas.cfm.org.br/normas/arquivos/resolucoes/BR/2014/2077_2014.pdf). Depois: alta, internação ou transferência |
| Vaga zero | Só o médico regulador, como exceção. Mesma resolução |
| Falta de quarto no plano | [Acomodação superior sem custo extra](https://www2.camara.leg.br/legin/fed/lei/1998/lei-9656-3-junho-1998-353439-normaatualizada-pl.html), se não houver leito na rede do plano |
| Urgência no plano | [Sem autorização prévia](https://bvsms.saude.gov.br/bvs/saudelegis/ans/2023/res0566_02_01_2023.html) |
| Prontuário | Guarda mínima de [20 anos após o último registro](https://www2.camara.leg.br/legin/fed/lei/2018/lei-13787-27-dezembro-2018-787543-publicacaooriginal-157119-pl.html) |
| Telemedicina | O paciente autoriza e pode pedir consulta presencial. Ver [telemedicine.md](telemedicine.md) |

Este documento não é parecer jurídico.

## 10. Riscos

| Risco | O que fazer |
|---|---|
| Escopo grande demais | Uma branch por vez. O que não está na fase espera |
| Regras diferentes da rotina real | Configuração por hospital e revisão profissional antes de uso real |
| Médico confiar demais na IA | Travas da seção 7 e teste com sugestões erradas de propósito |
| Prometer resultado sem prova | Todo número tem fonte. O nosso só aparece depois de medido |
| Expor dado ou segredo em repositório público | Só dados fictícios. Nenhuma chave no código |
| Custo de nuvem | Estimativa e aprovação antes de criar qualquer recurso |

## 11. O que falta confirmar

1. Médico para revisar o estudo de IA e escolher a condição, e enfermeiro para revisar o guia de cuidado.
2. Termos de uso e limites das APIs abertas.
3. Existência e acesso de uma API da CROSS.
4. Resolução SS 53/2020, sobre informar leitos no Portal CROSS: se continua em vigor.
5. Sanção do projeto de lei da RNDS, aprovado no Senado em 16 de dezembro de 2026.
6. Nome final do produto.

## 12. Documentos de detalhe

| Assunto | Documento |
|---|---|
| Casos de uso | [use-cases.md](../domain/use-cases.md) |
| Regras do leito e glossário | [bed-states.md](../domain/bed-states.md) e [glossary.md](../domain/glossary.md) |
| Fase 1 | [phase-1-beds.md](phase-1-beds.md) |
| Telas | [screens.md](screens.md) |
| Filas do SUS | [public-health.md](public-health.md) |
| Clínica, exames e WhatsApp | [clinic-vision.md](clinic-vision.md) |
| Financeiro e custos do hospital | [finance.md](finance.md) |
| Custo e suporte do software | [platform-operations.md](platform-operations.md) |
| Esteira de entrega e plano para a AWS | [delivery-pipeline.md](delivery-pipeline.md) |
| Telemedicina | [telemedicine.md](telemedicine.md) |
| IA clínica | [clinical-ai.md](clinical-ai.md) |
| Guia de cuidado para a enfermagem | [nursing-care.md](nursing-care.md) |
| Estudo completo, com fontes e limites | [hospital-technology-study.md](../research/hospital-technology-study.md) |
| Dúvidas respondidas | [questions-and-answers.md](../research/questions-and-answers.md) |

De vários artigos lemos só o resumo. Os limites da pesquisa estão na seção 11 do estudo.
