# Estudo: tecnologia para hospitais do SUS e particulares

> Pesquisa feita em 27 de dezembro de 2026, para decidir o que a plataforma deve resolver primeiro.
> Legenda: **[C]** lido na fonte citada · **[I]** conclusão nossa · **[?]** a confirmar.

## Índice

1. [Resumo](#1-resumo)
2. [CROSS e regulação em São Paulo](#2-cross-e-regulação-em-são-paulo)
3. [APIs e padrões](#3-apis-e-padrões)
4. [O que os estudos mostram](#4-o-que-os-estudos-mostram)
5. [Hospitais particulares](#5-hospitais-particulares)
6. [Tendências](#6-tendências)
7. [Leis e normas](#7-leis-e-normas)
8. [O que construir](#8-o-que-construir)
9. [O que não construir agora](#9-o-que-não-construir-agora)
10. [Perguntas para profissionais](#10-perguntas-para-profissionais)
11. [Limites deste estudo](#11-limites-deste-estudo)

## 1. Resumo

- **O maior problema não é falta de painel.** É dado que não circula, regra que não está escrita e etapa que ninguém mede.
- **Software sozinho não provou melhorar o fluxo.** Num hospital inglês com centro de comando, a parte de tecnologia, isolada, não mudou nenhum indicador de segurança medido.
- **O registro correto do leito é a base.** Sem ele não há painel, previsão nem integração confiável.
- **Não encontramos API aberta da CROSS.** A do SISREG existe, mas é restrita às Secretarias de Saúde.
- **Há um caminho aberto:** os dados abertos do Ministério e os modelos FHIR oficiais, que podem ser usados com dados sintéticos.

## 2. CROSS e regulação em São Paulo

### O que é

| Ponto | Situação |
|---|---|
| A CROSS não tem vagas, leitos nem fila própria. Ela intermedeia pedidos entre unidades | [C] [Perguntas frequentes](https://cross.spdmafiliadas.org.br/perguntas-frequentes/) |
| O sistema é o SIRESP, só para unidades de saúde ligadas ao SUS | [C] Mesma fonte |
| O Portal CROSS tinha seis módulos em 2024: pré-hospitalar, urgências, leitos, leitos com autorização de internação, ambulatorial e indicadores | [C] [Boletim da PGE-SP](https://revistas.pge.sp.gov.br/boletins/article/download/1583/1653) |
| O módulo ambulatorial novo se chama SIRESP Digital | [C] [Treinamento na região de Rio Preto](https://faceres.com.br/noticia.php?id=1902). [?] Estágio atual: o site oficial respondeu com erro |
| Unidades do Estado, contratadas ou conveniadas devem informar internações e movimentações no Portal CROSS em tempo real | [C] [Resolução SS 53/2020](https://www.legisweb.com.br/legislacao/?id=392925), art. 3, em cópia do LegisWeb. [?] Se continua em vigor |

A última linha é a mais útil para nós. O ciclo do leito que planejamos já produz esse dado: entrada, saída e mudança de leito, com horário [I].

### O que a auditoria do Tribunal de Contas encontrou

Auditoria do [TCESP](https://www.tce.sp.gov.br/6524-fila-por-consultas-sus-estadual-sobe-28-sp-e-chega-165-milhao-pedidos-aponta-tce), apresentada em 3 de dezembro de 2026 [C]:

| Achado | Número |
|---|---|
| Critérios avaliados com falha | 77 de 93 |
| Cidades com sistema próprio sem integração automática com o SIRESP | 30 de 31 |
| Cidades sem revisão periódica da fila | 43 de 51 |
| Cidades que não divulgam a ordem de espera em canal de fácil acesso | 45 de 51 |
| Faltas nas dez especialidades mais procuradas | 21,6% |
| Espera média em pedidos urgentes com prazo de 30 minutos | 2,4 horas |
| Espera média em pedidos com prazo de 3 horas | 15,3 horas |
| Prontos-socorros com pacientes há mais de 24 horas à espera de internação | 9 de 25 |

O governo estadual [contesta parte dos dados](https://agoralitoral.com.br/2026/12/14/tarcisio-contesta-auditoria-do-tce-e-diz-que-filas-do-sus-cairam/) e afirma que as filas caíram. A Secretaria também [informou](https://sbtnews.sbt.com.br/noticia/saude/sus-de-sp-casos-criticos-esperam-quase-5-vezes-o-previsto) que prepara um novo chamamento para a gestão da CROSS. O plano de ação tem prazo até 30 de abril de 2027.

### Dá para integrar?

- O [catálogo de APIs do Estado](https://rota.sp.gov.br/wps/portal/integrador/catalogoApis/API/cdesp-catalogos-ses-cross) tem uma página para a CROSS, mas ela não abriu aqui. Funções e autenticação: [?].
- O [manual estadual de dezembro de 2025](https://ses.sp.bvs.br/wp-content/uploads/2025/12/E_RS-SGGD-57_031225.pdf) exige processo formal, com descrição do projeto e das APIs. Entidades privadas podem pedir dados, sujeitos à LGPD e à decisão de um comitê [C].
- Uma empresa [anuncia integração com o SIRESP](https://genesis.tec.br/e-saude-integrado-ao-siresp-solicitacoes-de-regulacao-em-um-clique/) usando as credenciais do município [C]. Isso não prova que exista API pública.
- **Conclusão [I]:** a integração real precisa de um município ou hospital parceiro. Não devemos automatizar o acesso ao SIRESP com senha de outra pessoa.

## 3. APIs e padrões

Testes feitos em 27 de dezembro de 2026, sem chave.

### Abertas e testadas

| Fonte | O que traz | Uso possível | Resposta |
|---|---|---|---|
| [Dados abertos do Ministério da Saúde](https://apidadosabertos.saude.gov.br/v1/) | Hospitais, leitos totais e do SUS, equipamentos, regiões de saúde, produção hospitalar | Cadastro de unidades e comparação por região | 200 |
| Mesma API, ocupação na covid-19 | Ocupação por hospital, sem pacientes | Testar previsão contra regra simples | 200 |
| [InfoDengue](https://info.dengue.mat.br/) | Casos e nível de alerta por cidade e semana | Aviso de possível aumento de demanda | 200 |
| [IBGE Localidades](https://servicodados.ibge.gov.br/api/docs/localidades) | Cidades e regiões | Endereço e filtros | 200 |
| [ViaCEP](https://viacep.com.br/) | Endereço pelo CEP | Cadastro de unidade | 200 |
| [Open-Meteo](https://open-meteo.com/) | Previsão do tempo | Hipótese: ajuda a prever demanda | 200 |
| [HAPI FHIR](https://hapi.fhir.org/) | Servidor público de teste | Só com dados sintéticos | 200 |

A API do Ministério traz registros de anos diferentes. É preciso guardar a competência e a data da consulta. Falta conferir os termos de uso e os limites de cada serviço [?].

### Restritas

| Fonte | Quem acessa |
|---|---|
| API do SISREG | [Só Secretarias de Saúde](https://webatendimento.saude.gov.br/faq/sisreg) [C]. O SISREG está sendo trocado pelo [e-SUS Regulação](https://webatendimento.saude.gov.br/faq/esusregulacao) |
| RNDS | [Estabelecimento de saúde](https://fhir.saude.gov.br/pt-BR/credenciamento.html), com certificado digital, homologação e aprovação. A empresa de tecnologia pode apoiar [C] |
| CROSS e SIRESP | Unidades do SUS. API: [?] |

### Padrões que podemos seguir já

| Padrão | Para quê |
|---|---|
| [RIRA](https://fhir.saude.gov.br/rira/pt-BR/) | Pedido e agendamento na regulação do SUS. Situações: pendente, agendado, atendido, cancelado, falta, excluído e devolvido |
| [Sumário de Alta](https://fhir.saude.gov.br/sa/pt-BR/) | Registro da saída do hospital |
| [CMD](https://fhir.saude.gov.br/cmd/pt-BR/mi.html) | Dados mínimos de cada atendimento, em serviços públicos e privados (Portaria 11.952/2026) |
| [TISS](https://www.gov.br/ans/pt-br/assuntos/prestadores/padrao-para-troca-de-informacao-de-saude-suplementar-2013-tiss/padrao-tiss-novembro-2026) | Troca entre hospital e plano de saúde, inclusive [aviso de internação ou alta](https://www.gov.br/ans/pt-br/assuntos/prestadores/padrao-para-troca-de-informacao-de-saude-suplementar-2013-tiss/padrao-tiss_componente-organizacional_202611.pdf) |

O pacote do RIRA é público, tem exemplos e declara licença CC0 [C]. Podemos gerar um registro sintético e validá-lo sem enviar nada ao governo. Isso prova conhecimento do padrão, mas não é uma integração homologada.

Quem tem sistema próprio de regulação no SUS deve [enviar os dados todo dia à RNDS](https://www.gov.br/saude/pt-br/composicao/saes/drac/regulacao-do-acesso/compartilhamento-de-dados-com-a-rnds/compartilhamento-de-dados-com-a-rnds) (Portaria 6.656/2025) [C].

## 4. O que os estudos mostram

| Solução | Resultado | Força da evidência |
|---|---|---|
| Centro de comando hospitalar | Em Bradford, [tempo de internação sem mudança significativa](https://pmc.ncbi.nlm.nih.gov/articles/PMC10566538/). A mortalidade caiu, mas [também caiu no hospital sem o centro](https://pmc.ncbi.nlm.nih.gov/articles/PMC9884873/) | Média: séries no tempo, um hospital |
| Painéis digitais | Tempo de internação: [28 resultados com queda, 10 iguais e 5 com aumento](https://pmc.ncbi.nlm.nih.gov/articles/PMC12296400/) | Média: revisão, estudos variados |
| Núcleo Interno de Regulação | Num hospital universitário brasileiro, [ganho equivalente a 40 leitos por mês](https://pmc.ncbi.nlm.nih.gov/articles/PMC8966057/), com internações mais curtas | Baixa: um hospital, antes e depois |
| Lean nas Emergências | Em 142 hospitais, [lotação 44,1% menor e internação 16,1% mais curta](https://doi.org/10.21203/rs.3.rs-10483171/v1). Em outro estudo, um hospital [não melhorou](https://doi.org/10.20944/preprints202303.0215.v2) | Baixa: antes e depois, ainda sem revisão por pares |
| Regulação com telemedicina | No RegulaSUS, [584,8 dias até a consulta, contra 607,0 no grupo comparado](https://doi.org/10.1177/1357633x20963935) | Média: 100 mil pacientes, com comparação |
| Lembrete por mensagem | Faltas em colonoscopia: [8,9% com SMS e 11,9% sem](https://doi.org/10.1111/jgh.15218) | Boa: estudo com sorteio, em Hong Kong |
| Prever quem vai faltar | Uma revisão [achou benefício](https://pmc.ncbi.nlm.nih.gov/articles/PMC9933067/). Um teste de 2026 com ligações [não achou: 21,9% contra 22,0%](https://pmc.ncbi.nlm.nih.gov/articles/PMC13437018/) | Mista |
| Prever demanda de leitos | [Erro de 0,49% a 4,10%](https://pmc.ncbi.nlm.nih.gov/articles/PMC8889525/) em dados passados | Baixa para o nosso caso: não mede melhora no fluxo |
| Kanban de leitos | [Melhora a comunicação](https://doi.org/10.1590/1983-1447.2025.20240355.en), mas falta de pessoal e resistência atrapalham | Baixa: entrevistas |

**Leitura [I]:** os melhores resultados aparecem quando o processo muda junto. A tela deve mostrar o próximo responsável e o tempo parado, não só números.

## 5. Hospitais particulares

- **Operação:** nos hospitais da Anahp, a [ocupação foi de 76,85% e a internação média, de 3,72 dias](https://medicinasa.com.br/anahp-10-observatorio/), no primeiro trimestre de 2026 [C]. São associados da entidade, não todos os hospitais particulares.
- **Dinheiro:** eles recebem em 73,84 dias, em média, e pagam fornecedores em 48,38 [C, mesma fonte]. Autorização e conta sem erro pesam tanto quanto o leito [I].
- **Troca de dados:** só [28% dos estabelecimentos privados](https://cetic.br/pt/noticia/uso-de-inteligencia-artificial-avanca-na-saude-brasileira-mas-ainda-se-concentra-em-tarefas-operacionais/) têm sistema que envia ou recebe encaminhamento eletrônico. No setor público, são 64% [C].
- **Particular também atende o SUS:** no Agora Tem Especialistas, hospitais trocam dívidas por atendimento. Até fevereiro de 2026, [nove hospitais regularizaram R$ 453 milhões](https://www.gov.br/fazenda/pt-br/assuntos/noticias/2026/fevereiro/hospitais-regularizam-r-453-milhoes-de-dividas-com-a-uniao-via-agora-tem-especialistas) [C].

| Necessidade | SUS | Particular |
|---|---|---|
| Leito correto em tempo real | Sim | Sim |
| Alta planejada e limpeza rápida | Sim | Sim |
| Pedido de vaga entre hospitais | CROSS ou central local | Rede própria e plano |
| Fila e transparência | Sim | Agenda |
| Autorização e conta | AIH | TISS |

O núcleo é o mesmo. A diferença fica na borda: regulação de um lado, plano de saúde do outro [I].

**Sugestão:** manter as filas do SUS só em hospital público, como no protótipo, e permitir que um particular tenha **leitos contratados pelo SUS**, identificados como tal. A decisão está em aberto.

## 6. Tendências

| Tendência | O que existe | Nossa posição |
|---|---|---|
| Hospital inteligente do SUS | [800 leitos em São Paulo, previsto para 2029](https://www.gov.br/saude/pt-br/assuntos/noticias/2026/outubro/ministerio-da-saude-assina-contrato-de-gestao-do-hospital-inteligente-e-da-rede-de-utis-conectadas). A meta é baixar a emergência de 17 para 4 horas. É meta, não resultado | Acompanhar. Confirma o valor de leito, alta e regulação integrados |
| UTI conectada | [60 leitos ligados a uma central](https://www.gov.br/saude/pt-br/assuntos/noticias/2026/setembro/ministerio-da-saude-apresenta-central-de-comando-das-utis-inteligentes-do-sus), meta de 280 | Fora do escopo: exige equipamento médico |
| IA nos hospitais | [31% dos locais com mais de 50 leitos usam IA](https://cetic.br/pt/noticia/uso-de-inteligencia-artificial-avanca-na-saude-brasileira-mas-ainda-se-concentra-em-tarefas-operacionais/), mais para organizar processos clínicos e administrativos | Começar por tarefas administrativas |
| IA que escreve resumo de alta | Em 100 casos, [qualidade parecida com a dos médicos](https://pmc.ncbi.nlm.nih.gov/articles/PMC12053800/) | Futuro, só como rascunho que o médico revisa e assina |
| Internação em casa | [Segurança semelhante à do hospital](https://pmc.ncbi.nlm.nih.gov/articles/PMC12850592/) em adultos selecionados | Futuro: um tipo de "leito" fora do prédio |
| Gêmeo digital | [Muitas propostas](https://pmc.ncbi.nlm.nih.gov/articles/PMC13603427/). Não achamos estudo com comparação sobre fluxo de leitos | O mapa 3D é uma visualização, não um gêmeo digital |
| IA na regulação | No Rio Grande do Norte, um modelo [prevê alta ou óbito](https://pmc.ncbi.nlm.nih.gov/articles/PMC11684685/) para apoiar o regulador | Não usar: priorizar paciente é decisão da equipe |

## 7. Leis e normas

| Norma | Efeito para nós |
|---|---|
| [PL 6.285/2026, da RNDS](https://www12.senado.leg.br/noticias/materias/2026/12/17/senado-aprova-regulamentacao-da-rede-nacional-de-dados-em-saude) | Aprovado no Senado em 16 de dezembro de 2026 e enviado à sanção. Inclui serviços privados, proíbe vender dados pessoais e exige registro de acesso. Permite cobrar por serviço técnico de integração [C] |
| [PL 2.338/2023, da IA](https://dadosabertos.camara.leg.br/api/v2/proposicoes/2487262) | Na Câmara, em urgência, sem votação do texto até 21 de dezembro de 2026 [C] |
| Anvisa, RDC 657/2022 | Um [resumo jurídico](https://www.mattosfilho.com.br/unico/marco-regulatorio-softwares/) diz que software só administrativo fica fora. Previsão clínica pode entrar. Conferir na [orientação de dezembro de 2026](https://www.gov.br/anvisa/pt-br/assuntos/noticias-anvisa/2026/anvisa-publica-nova-versao-de-perguntas-e-respostas-sobre-software-como-dispositivo-medico) [?] |
| LGPD | Dado de saúde é sensível: acesso mínimo, motivo e registro |

## 8. O que construir

Ordem pensada por problema comprovado, dado disponível e esforço.

| Ordem | Entrega | Problema | Como medir |
|---|---|---|---|
| 1 | Cadastro e ciclo do leito, com horário e responsável em cada etapa | Leito parado sem ninguém perceber | Tempo entre a saída de um paciente e a entrada do próximo |
| 2 | Alta prevista e pendências, informadas pela equipe | Alta que atrasa por exame, transporte ou remédio | Diferença entre alta prevista e saída |
| 3 | Cadastro de hospitais pelos dados abertos | Digitar e manter dados à mão | Unidades encontradas e campos vazios |
| 4 | Pedido de vaga entre hospitais, com prazo, resposta e motivo de recusa | Espera sem rastro na regulação | Tempo até a resposta e motivos de recusa |
| 5 | Revisão da fila e confirmação de presença | Cadastro antigo e faltas | Pedidos revisados e taxa de faltas |
| 6 | Registro RIRA com dados sintéticos, validado | Sistemas que não se falam | Registros aceitos pelo validador |
| 7 | Previsão de ocupação | Decidir em cima da hora | Erro menor que o da regra simples |

As entregas 1 e 2 servem ao SUS e aos particulares. A 7 só entra se vencer a regra simples no mesmo teste.

### Ajustes pequenos no desenho atual

- Usar na fila as situações do RIRA, incluindo **falta** e **devolvido**.
- Mostrar em cada etapa **há quanto tempo está parada** e **quem é o próximo**.
- Separar leitos próprios, de plano e contratados pelo SUS, se a sugestão da seção 5 for aceita.

## 9. O que não construir agora

- **IA que ordena pacientes ou sugere tratamento:** fora das regras do projeto.
- **Rastreamento por câmera ou etiqueta:** caro, invasivo e sem hospital para testar.
- **Robôs e sensores no leito:** dependem de equipamento e de certificação.
- **Integração com a CROSS sem parceiro:** não há autorização.
- **Promessa de reduzir filas:** só depois de medir num hospital real.

## 10. Perguntas para profissionais

1. Onde o leito fica mais tempo parado: alta, limpeza, conferência ou transporte?
2. Quem informa o Portal CROSS hoje, e quantas vezes digita o mesmo dado?
3. Por quais motivos uma vaga é recusada? Eles são registrados?
4. A alta prevista é preenchida? Alguém usa?
5. No particular, quanto tempo a autorização do plano segura um leito?
6. Qual informação mudaria uma decisão no começo do plantão?

## 11. Limites deste estudo

- É uma busca de um dia, não uma revisão sistemática.
- De vários artigos lemos só o resumo.
- Do TCESP lemos a notícia oficial, não o relatório completo.
- O PDF do Observatório Anahp não abriu. Usamos uma notícia sobre o balanço trimestral.
- Nenhum profissional de hospital foi ouvido ainda.
