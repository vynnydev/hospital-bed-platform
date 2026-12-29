# Guia de cuidado para a enfermagem

> Situação: aprovado como estudo em 28 de dezembro de 2026. Nada disto está no código.
> Legenda: **[C]** lido na fonte citada · **[R]** lido só no resumo · **[I]** conclusão nossa · **[?]** a confirmar. Não é parecer jurídico.

## 1. Resposta curta

**O enfermeiro prescreve. O sistema mostra como fazer.**

- O técnico vê um vídeo curto e o passo a passo do cuidado que foi prescrito.
- A IA pode propor cuidados de uma biblioteca revisada, **só ao enfermeiro** e só com pacientes fictícios.
- Usar com pacientes reais exige regularização ou pesquisa aprovada.

## 2. O que as normas dizem

| Regra | O que muda no sistema |
|---|---|
| Diagnóstico e prescrição de enfermagem são só do enfermeiro ([Resolução Cofen 736/2024](https://www.cofen.gov.br/resolucao-cofen-no-736-de-17-de-janeiro-de-2024/), art. 6º) [C] | A proposta não vira cuidado sem a decisão dele |
| Técnicos e auxiliares executam e checam os cuidados prescritos, com supervisão (art. 7º) [C] | O técnico só vê o que foi prescrito |
| O [novo Código de Ética](https://cofen.gov.br/cofen-aprova-novo-codigo-de-etica-dos-profissionais-de-enfermagem/) exige declarar e registrar o uso de IA, com supervisão humana [C, notícia; falta ler o texto final] | Registro automático da proposta, da decisão e das versões |
| Recomendar conduta a partir do prontuário é dispositivo médico para a Anvisa. Ver [clinical-ai.md](clinical-ai.md#anvisa) [C] | Só pacientes fictícios, em módulo separado e desligado por padrão |

## 3. Como funciona

![Do caso fictício à passagem de plantão](../diagrams/bpmn/nursing-care-guide.png)

- Faltou dado, ou o caso está fora da biblioteca: **o sistema não propõe**.
- A passagem de plantão é um rascunho com o que já foi registrado. O enfermeiro corrige e assina.

## 4. Etapas

| Etapa | O que faz | Avança quando |
|---|---|---|
| 1. Biblioteca | Protocolos oficiais, com versão, data e licença | 5 cuidados revisados por um enfermeiro |
| 2. Consulta | Responde com o trecho e a fonte, ou diz que não encontrou | Acha o trecho certo mais vezes que a busca por palavras |
| 3. Proposta | Propõe cuidados ao enfermeiro, que aceita, muda ou rejeita | Zero proposta fora do protocolo |
| 4. Vídeo | Roteiro tirado do protocolo. Um enfermeiro aprova antes de publicar | Lista de conferência da técnica 100% certa |
| 5. Modelo próprio | Só onde a busca ou uma regra não bastarem | Erra menos que a etapa 3, no mesmo teste |
| 6. Imagem | Estudo à parte, com base pública licenciada | Decisão própria |

A biblioteca pode ser reunida desde já. As etapas 2 em diante dependem da internação, do login e dos perfis para entrar no produto.

## 5. Como escolher o caminho da IA

![Cinco caminhos, os mesmos casos, trava, nota e escolha](../diagrams/architecture/nursing-ai-test.png)

- **Por que testar o idioma:** em 2.892 casos brasileiros, o inglês acertou de 7,5 a 12,1 pontos a mais ao achar o diagnóstico. Em exames e plano de tratamento, a vantagem sumiu ([ClinicalBr](https://arxiv.org/abs/2606.07853)) [R].
- **Risco de traduzir:** tradução automática já trocou siglas e termos médicos ([estudo de 2024](https://doi.org/10.3390/info15100585)) [R].
- **Biblioteca em português:** o Titan Embeddings V2 perde qualidade quando a pergunta e o documento estão em [idiomas diferentes](https://docs.aws.amazon.com/bedrock/latest/userguide/titan-embedding-models.html) [C].
- **Comprehend Medical e HealthScribe não entram:** os dois trabalham só em inglês dos EUA. O primeiro [marca termos em um texto](https://docs.aws.amazon.com/comprehend-medical/latest/dev/comprehendmedical-welcome.html), não responde perguntas [C].

## 6. O que a busca com IA não resolve

- Uma revisão de 30 estudos viu ganho desigual e [erros que continuam](https://www.researchgate.net/publication/405011558_Retrieval-Augmented_Large_Language_Models_for_Clinical_Decision_Support_A_Systematic_Review_of_Hallucination_Mitigation_and_Evidence_Grounding) [R].
- Em outro estudo, ainda sem revisão por pares, as afirmações sem base [subiram de 5% para 43,6%](https://www.medrxiv.org/content/10.64898/2026.02.13.26346256v1.full.pdf) quando a busca usava texto clínico bruto [R].

**Leitura [I]:** a qualidade da biblioteca pesa mais que o modelo.

## 7. O que não fazer

- Vídeo de técnica criado por IA sem revisão de um enfermeiro.
- Foto de paciente do sistema analisada por IA.
- Procedimento interno de um hospital sem autorização.
- Prometer melhora do paciente: isso exige estudo clínico.

## 8. O que falta

1. Um **enfermeiro** para escolher os 5 cuidados, revisar a biblioteca e escrever as respostas do teste.
2. A licença de cada documento e de cada vídeo.
3. O texto final do novo Código de Ética.
