# IA clínica com aprovação médica: o que é possível

> Situação: aprovado como estudo em 27 de dezembro de 2026. Nada disto está no código.
> Legenda: **[C]** lido na fonte citada · **[I]** conclusão nossa. Este texto não é parecer jurídico.

## 1. Resposta curta

- **É permitido?** Sim, como apoio ao médico. A decisão final é sempre dele.
- **Basta o médico aprovar?** Não. A aprovação não dispensa a Anvisa e não evita todos os erros.
- **Dá para fazer aqui?** Sim, como estudo com pacientes fictícios, em módulo separado e desligado por padrão.
- **Pode ir para um hospital real?** Só depois da regularização ou dentro de uma pesquisa clínica aprovada.

## 2. O que as normas dizem

### Conselho Federal de Medicina

[Resolução CFM 2.454/2026](https://sistemas.cfm.org.br/normas/arquivos/resolucoes/BR/2026/2454_2026.pdf) [C]:

| Regra | O que muda no sistema |
|---|---|
| O médico pode usar IA como apoio e responde pela decisão (arts. 3º, 4º e 7º) | Nada acontece sem a ação dele |
| Ele pode aceitar ou rejeitar a sugestão, sem ser penalizado (arts. 18 e 19) | Aceitar, mudar e rejeitar têm o mesmo destaque |
| O uso de IA fica registrado no prontuário (art. 4º) | Registro automático, com a versão do modelo |
| O paciente é informado e pode recusar (art. 5º) | Autorização antes, com opção de recusar |
| A IA não comunica diagnóstico nem tratamento sem mediação humana (art. 5º) | A sugestão nunca aparece para o paciente |
| A instituição avalia o risco e, se adotar sistema próprio, cria uma comissão com coordenação médica (arts. 12 e 14) | Precisa de um hospital ou clínica responsável |

### Anvisa

[Perguntas e respostas sobre software médico](https://www.gov.br/anvisa/pt-br/centraisdeconteudo/publicacoes/produtos-para-a-saude/manuais/p-r-software.pdf), versão de dezembro de 2026 [C]:

| Função | Enquadramento |
|---|---|
| Consultar protocolos e artigos, sem usar dados do paciente | Não é dispositivo médico |
| Classificar risco e sugerir **exames**, só com protocolos consolidados | Não é dispositivo médico |
| Recomendar condutas ou exames a partir do prontuário | Dispositivo médico, classe II, III ou IV |
| Analisar imagem do olho para detectar doença | Dispositivo médico |

- A classe depende do dano que uma decisão errada pode causar. Na classe II, o caminho é a notificação. Nas classes III e IV, o registro.
- Um módulo separado pode ser regularizado sozinho. Se tudo estiver misturado, o sistema inteiro pode precisar de regularização.
- Um projeto-piloto com pacientes reais, mesmo gratuito, também exige regularização ou pesquisa clínica aprovada. A exceção é o software de classe I ou II que o próprio serviço de saúde desenvolve e usa.

## 3. Por que "o médico aprova" não basta

| Estudo | Resultado |
|---|---|
| [Ensaio com 44 médicos treinados em IA](https://doi.org/10.1056/aioa2501001) | Com sugestões erradas da IA, o acerto foi de 73,3%, contra 84,9% com sugestões corretas |
| [Ensaio com 72 médicos](https://doi.org/10.64898/2026.06.01.26354596), ainda sem revisão por pares | Um aviso de confiança em cada caso melhorou a nota em 7,6 pontos percentuais |
| [IA em exame de olho no sul do Brasil](https://doi.org/10.20945/2359-4292-2026-0051) | Achou todos os casos de retinopatia diabética (sensibilidade de 100%), mas com especificidade de 66,3% |
| [A mesma ideia, com idosos em São Paulo](https://doi.org/10.1590/1806-9282.20260862) | Para qualquer alteração no olho, a sensibilidade foi de 25,7% |
| [Apoio à prescrição de antibióticos](https://pmc.ncbi.nlm.nih.gov/articles/PMC13531242/) | Em 17 de 32 estudos, menos antibióticos receitados. O uso pelos médicos variou muito |

**Leitura [I]:** o médico tende a confiar numa sugestão errada. E um modelo bom para uma tarefa pode falhar em outra parecida. A tela e o teste precisam tratar esses dois riscos.

## 4. Quatro caminhos

| Caminho | O que faz | Risco e esforço | Quando não usar |
|---|---|---|---|
| **A. Consulta a protocolos** | Encontra o trecho do protocolo e mostra a fonte | Baixo | Se a pessoa espera uma resposta para um paciente específico |
| **B. Próximo exame pelo protocolo** | Compara o caso com um protocolo consolidado e aponta o exame previsto | Médio | Se misturar protocolos ou criar critério próprio |
| **C. Opções de tratamento** | Mostra as opções do protocolo para o caso, e o médico decide | Alto: é dispositivo médico | Casos graves, crianças, gestantes ou dados incompletos |
| **D. Achados em imagem** | Marca regiões do exame para o médico laudar | Alto: é dispositivo médico, precisa de base e validação | Sem base com licença ou sem especialista |

### Ordem escolhida

Construir **A, depois B e então C**, com uma única condição de baixo risco e pacientes fictícios. O D fica para um estudo próprio.

- **Fonte:** [protocolos clínicos do Ministério da Saúde](https://www.gov.br/saude/pt-br/assuntos/pcdt).
- **Base possível para o D:** [BRSET](https://physionet.org/content/brazilian-ophthalmological/), com 16.266 fotos de retina de pacientes brasileiros. O acesso exige credencial, treinamento e termo de uso. São imagens reais sem identificação, o que pede uma nova exceção à regra de dados sintéticos.

## 5. Como o caminho C funcionaria

1. O paciente fictício autoriza o uso de IA.
2. O médico escreve primeiro a própria avaliação.
3. Uma **regra escrita e testada**, tirada do protocolo, escolhe as opções possíveis.
4. A IA só localiza e resume o trecho que justifica cada opção. Ela não cria opções.
5. A tela mostra a fonte, os dados usados, o que falta e as contraindicações.
6. O médico aceita, muda ou rejeita, com motivo, e assina.
7. O registro guarda a sugestão, a decisão, a versão do protocolo e a do modelo.

![Fluxo do estudo, da autorização do paciente à assinatura do médico](../diagrams/bpmn/clinical-ai-review.png)

### Travas

- Faltou um dado obrigatório ou o caso está fora do protocolo: **o sistema não sugere**.
- Sem dose na primeira versão.
- Sem "aceitar tudo", opção já marcada ou aprovação automática.
- Aviso fixo: "Estudo com pacientes fictícios. Não usar em atendimento."
- Botão para desligar, e o resto do sistema continua funcionando.
- Serviço separado, sem acesso ao banco dos leitos.

## 6. Como provar que funciona

| Medida | Condição para seguir |
|---|---|
| Opção igual à do protocolo, em casos fictícios revisados por um médico | 100% nas regras escritas |
| Sugestão sem fonte ou com fonte errada | Zero no conjunto de teste |
| Casos fora do protocolo em que o sistema se cala | 100% |
| Sugestões erradas de propósito que o médico rejeita | Medir com médicos convidados, sem pacientes |
| Comparação com a busca simples por palavras | A IA só fica se localizar o trecho certo mais vezes |

As condições são metas do projeto, não exigências de uma norma.

## 7. Decisão

Aprovado em 27 de dezembro de 2026: construir os caminhos A, B e C, nesta ordem, como estudo com pacientes fictícios. Começa depois da fase 1.

**Regra do projeto:** a IA pode mostrar opções de um protocolo, com fonte, só para o médico, em módulo de estudo separado. O estudo de [enfermagem](nursing-care.md) segue a mesma regra, com propostas só para o enfermeiro. Priorizar pacientes por IA continua fora.

Antes de começar o caminho C, faltam:

1. Um **médico** para escolher a condição, revisar as regras e os casos de teste.
2. A **condição** da primeira versão, com protocolo publicado e baixo risco.
