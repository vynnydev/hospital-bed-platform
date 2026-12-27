# Dúvidas da plataforma, respondidas

> Pesquisa feita em 27 de dezembro de 2026. Complementa o [estudo de tecnologia para hospitais](hospital-technology-study.md).
> Legenda: **[C]** lido na fonte citada · **[I]** conclusão nossa · **[?]** a confirmar.

## 1. Leitos do SUS em hospital particular

**Um hospital particular pode ter leitos do SUS?** Sim. A [Constituição, art. 199](https://www2.camara.leg.br/legin/fed/consti/1988/constituicao-1988-5-outubro-1988-322142-normaatualizada-pl.html), permite, por contrato ou convênio, com preferência para entidades filantrópicas e sem fins lucrativos [C].

**Isso acontece na prática?** Sim. Numa amostra de 1.000 registros dos [dados abertos do Ministério](https://apidadosabertos.saude.gov.br/v1/), 118 dos 298 hospitais privados tinham leitos do SUS. Entre os filantrópicos, eram 322 de 340 [C]. São os primeiros registros devolvidos, não um retrato do país.

**Quem controla a fila desses leitos?** O gestor do SUS. O hospital contratado deve [colocar todo o serviço contratado à disposição da regulação](https://bvsms.saude.gov.br/bvs/saudelegis/gm/2014/prt3410_30_12_2013.html) (Portaria 3.410/2013) [C].

**O que muda na plataforma [I]:**

- O leito ganha a informação de quem paga: próprio, plano ou SUS.
- O particular mostra seus leitos do SUS e recebe pedidos da regulação.
- A fila continua sendo do gestor público. O particular não cria nem reordena a fila.

## 2. Regras do leito

A [Portaria 312/2002](https://www.cff.org.br/userfiles/file/portarias/312.pdf) padroniza os termos do censo hospitalar. O [manual do Ministério](https://www.cosemssp.org.br/wp-content/uploads/2021/04/Manual_NIR.pdf) orienta o Núcleo Interno de Regulação (NIR). Há também o [manual de um hospital universitário](https://www.gov.br/hubrasil/pt-br/hospitais-universitarios/regiao-centro-oeste/hu-ufgd/acesso-a-informacao/pops-protocolos-e-processos/gad/ma-nir-001-manual-de-normas-e-rotinas-do-nucleo-interno-de-regulacao-nir-v-2.pdf), citado aqui como exemplo.

| Dúvida | Resposta | Nossas regras |
|---|---|---|
| Com alta dada, o leito já está livre? | Não. Fica ocupado até a saída efetiva [C, Portaria] | Já estão certas |
| Trocar de leito é nova internação? | Não. Mudar de unidade dentro do hospital mantém a mesma internação [C, Portaria] | Já estão certas |
| Quais são os motivos de saída? | Alta, evasão, desistência do tratamento, transferência e óbito [C, Portaria] | Desistência incluída, também chamada de alta a pedido |
| O que justifica um bloqueio? | Manutenção, falta temporária de pessoal ou características de outro paciente do quarto. Falta de roupa de cama não vale [C, Portaria] | Usar esses motivos na lista |
| Existe leito extra? | Sim. Conta quando está em uso. Vazio, não conta como vago [C, Portaria] | Tipo do leito incluído |
| Leito de observação é igual? | Não. É para menos de 24 horas e não conta como internação, com exceções [C, Portaria] | Tipo do leito incluído |
| Quem decide sobre o leito? | O enfermeiro do NIR autoriza internações, trocas e bloqueios [C, manual do Ministério] | É o nosso "gestor de leitos" |
| Como medir a limpeza? | Da saída física do paciente até o leito higienizado e liberado [C, manual do Ministério] | O ciclo já guarda esses horários |
| Quarto por sexo é regra? | O hospital do exemplo realoca pacientes para formar enfermaria feminina ou masculina [C]. Não achamos lei nacional [?] | Manter como alerta, configurável por hospital |
| Quanto dura uma reserva? | Não achamos prazo nacional. No exemplo, o leito de UTI para cirurgia é reservado após as 19h da véspera [C] | 2 horas, configurável |
| Quem limpa e quem libera? | Parece variar por hospital e conselho regional de enfermagem. Só vimos resumos dos pareceres, porque as páginas não abriram [?] | A enfermagem libera, por decisão do projeto |

## 3. Urgência e regulação

- **Quanto tempo um paciente pode ficar na emergência?** Até 24 horas. Depois, deve ter alta, ser internado ou transferido ([CFM 2.077/2014](https://sistemas.cfm.org.br/normas/arquivos/resolucoes/BR/2014/2077_2014.pdf)) [C]. Serve como marca para o alerta.
- **Quem pode usar a "vaga zero"?** Só o médico regulador de urgências, como exceção [C, mesma norma]. A tela deve registrar quem decidiu e o motivo.
- **A fila deve ser pública?** O [PL 335/2024](https://medicinasa.com.br/filas-sus-protecao-dados/) obriga a divulgar as filas respeitando a LGPD. Em dezembro de 2025, passou em uma comissão da Câmara. Andamento atual: [?]. Nossa tela usa o número do pedido, sem nome.

## 4. Planos de saúde

- **Faltou o quarto do plano. O paciente espera?** Não deveria. A [Lei 9.656/1998, art. 33](https://www2.camara.leg.br/legin/fed/lei/1998/lei-9656-3-junho-1998-353439-normaatualizada-pl.html), garante acomodação superior sem custo extra quando não há leito na rede do plano [C]. O sistema deve sugerir essa opção, não bloquear.
- **Urgência espera autorização?** Não. A [RN 566/2022](https://bvsms.saude.gov.br/bvs/saudelegis/ans/2023/res0566_02_01_2023.html) dispensa autorização prévia. Para internação eletiva, o prazo é de até 21 dias úteis [C].

## 5. Dados e inteligência artificial

- **A plataforma precisa de registro na Anvisa?** Software só administrativo é [dispensado](https://www.gov.br/anvisa/pt-br/centraisdeconteudo/publicacoes/produtos-para-a-saude/manuais/p-r-software.pdf). Perde essa condição se sugerir conduta, priorizar pacientes pela condição de saúde ou gerar alerta clínico. Nesses casos, pode precisar de análise [C]. As regras do projeto já evitam os três [I].
- **E a IA que sugere tratamento para o médico aprovar?** Entra nesse caso. As condições estão em [IA clínica com aprovação médica](../plans/clinical-ai.md).
- **Por quanto tempo guardar os dados?** O prontuário, por pelo menos [20 anos após o último registro](https://www2.camara.leg.br/legin/fed/lei/2018/lei-13787-27-dezembro-2018-787543-publicacaooriginal-157119-pl.html) [C]. Por isso, nada de apagar histórico: corrige-se com um novo registro [I].

## 6. Decisões tomadas em 27 de dezembro de 2026

| Assunto | Decisão |
|---|---|
| Motivo de saída "desistência do tratamento" | Entra na fase 1 |
| Tipo do leito: internação, observação e extra | Entra na fase 1 |
| Regras que variam por hospital | São regras do produto, com padrão nosso. Ver [regras do leito, seção 9](../domain/bed-states.md#9-decisões-do-projeto) |
| Ocupação real da covid-19, por hospital e sem pacientes | Só para testar a previsão, mais tarde |
| IA que sugere tratamento para o médico aprovar | Aprovada como estudo, com pacientes fictícios. Ver [IA clínica com aprovação médica](../plans/clinical-ai.md) |

## 7. O que vale perguntar a um profissional

Nada disso impede o desenvolvimento, mas ajuda a escolher prioridades.

1. Em que etapa o leito fica mais tempo parado?
2. No particular, o mesmo leito pode alternar entre plano e SUS?
3. Quem informa a CROSS, e quantas vezes o mesmo dado é digitado?
