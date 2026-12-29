# Casos de uso

> Situação: 29 de dezembro de 2026. Lista tudo o que foi planejado: 113 casos de uso.
> **Pronto:** funciona no produto (3) · **Protótipo:** desenhado com dados simulados (53) · **Planejado:** decidido, ainda sem tela ou sem ação completa (57).
> Motivos e ordem: [planejamento e evidências](../plans/product-plan.md). Termos: [glossário](glossary.md).

## Índice

1. [Quem usa](#1-quem-usa)
2. [Lista completa](#2-lista-completa)
3. [Casos principais da fase 1](#3-casos-principais-da-fase-1)
4. [Pedido de vaga entre hospitais](#4-pedido-de-vaga-entre-hospitais)
5. [Opções de tratamento com aprovação médica](#5-opções-de-tratamento-com-aprovação-médica)
6. [Regras que valem para todos](#6-regras-que-valem-para-todos)
7. [O que não é caso de uso](#7-o-que-não-é-caso-de-uso)

## 1. Quem usa

| Quem | O que busca |
|---|---|
| Gestor de leitos | Encontrar o leito certo e resolver o que está parado |
| Enfermagem | Registrar alta e saída, e liberar o leito |
| Limpeza | Saber qual leito limpar primeiro |
| Médico | Decidir e assinar o que é de saúde |
| Médico regulador e equipe de regulação | Encaminhar pacientes e cuidar das filas do SUS |
| Farmácia | Conferir remédios e estoque |
| Recepção | Confirmar consultas e atender mensagens |
| Administrador | Cuidar do cadastro, dos perfis e dos módulos |
| Financeiro | Receber pelas contas e acompanhar os custos |
| Quem desenvolve | Cuidar do custo e do funcionamento do software |
| Paciente ou cidadão | Acompanhar o que é seu e autorizar o uso de IA |
| Sistema | Aplicar prazos e regras automáticas |

Na fase 1 existem quatro perfis: gestor de leitos, enfermagem, limpeza e administrador.

## 2. Lista completa

### Base

| Código | Caso de uso | Quem | Situação |
|---|---|---|---|
| SYS-01 | Ver se o sistema está disponível | Todos os perfis | Pronto |

### Leitos (fase 1)

| Código | Caso de uso | Quem | Situação |
|---|---|---|---|
| BED-01 | Cadastrar andar, área, quarto e leito, com tipo | Administrador | Planejado |
| BED-02 | Cadastrar um leito extra quando falta leito | Administrador | Planejado |
| BED-03 | Ver o mapa de leitos por andar e área | Todos os perfis | Pronto |
| BED-04 | Filtrar o mapa por estado | Todos os perfis | Pronto |
| BED-05 | Abrir a ficha do leito, com estado e histórico | Todos os perfis | Protótipo |
| BED-06 | Internar um paciente em um leito | Gestor de leitos | Planejado |
| BED-07 | Seguir com um leito em alerta, com justificativa | Gestor de leitos | Planejado |
| BED-08 | Reservar um leito, com motivo e prazo | Gestor de leitos | Planejado |
| BED-09 | Cancelar uma reserva, com motivo | Gestor de leitos | Planejado |
| BED-10 | Encerrar a reserva vencida | Sistema | Planejado |
| BED-11 | Pedir a transferência para outro leito | Enfermagem | Planejado |
| BED-12 | Aprovar ou rejeitar a transferência | Gestor de leitos | Planejado |
| BED-13 | Concluir ou cancelar a transferência | Gestor de leitos | Planejado |
| BED-14 | Informar ou mudar a alta prevista | Enfermagem | Planejado |
| BED-15 | Registrar ou cancelar a alta dada | Enfermagem | Planejado |
| BED-16 | Confirmar a saída do paciente, com motivo | Enfermagem | Planejado |
| BED-17 | Ver a fila de limpeza, por espera | Limpeza | Planejado |
| BED-18 | Iniciar e concluir a limpeza | Limpeza | Planejado |
| BED-19 | Liberar o leito ou reprovar a limpeza | Enfermagem | Planejado |
| BED-20 | Bloquear um leito, com motivo | Gestor de leitos | Planejado |
| BED-21 | Desbloquear um leito | Gestor de leitos | Planejado |
| BED-22 | Consultar quem fez cada mudança e quando | Gestor de leitos | Planejado |
| BED-23 | Registrar um pedido de leito, com a especialidade necessária | Gestor de leitos | Planejado |

### Operação (fase 2)

| Código | Caso de uso | Quem | Situação |
|---|---|---|---|
| OPS-01 | Entrar e sair do sistema | Todos os perfis | Protótipo |
| OPS-02 | Definir o que cada perfil pode fazer | Administrador | Protótipo |
| OPS-03 | Mudar tema, tamanho da letra e movimento | Todos os perfis | Protótipo |
| OPS-04 | Seguir o instrutor no primeiro uso | Todos os perfis | Protótipo |
| OPS-05 | Receber aviso de etapa parada | Gestor de leitos, enfermagem e limpeza | Planejado |
| OPS-06 | Receber aviso de paciente em observação há 24 horas | Gestor de leitos | Planejado |
| OPS-07 | Ver o mapa mudar sem recarregar a página | Todos os perfis | Planejado |
| OPS-08 | Listar o que falta para a alta: exame, transporte ou remédio | Enfermagem | Planejado |
| OPS-09 | Ver o tempo de cada etapa e a taxa de ocupação | Gestor de leitos | Protótipo |
| OPS-10 | Identificar quem paga o leito: próprio, plano ou SUS | Gestor de leitos | Planejado |
| OPS-11 | Sugerir acomodação superior quando falta leito no plano | Sistema | Planejado |
| OPS-12 | Abrir a ficha pelo QR Code do leito | Enfermagem | Planejado |
| OPS-13 | Configurar prazo da reserva e alertas do hospital | Administrador | Planejado |

### Rede de unidades (fase 2b)

| Código | Caso de uso | Quem | Situação |
|---|---|---|---|
| NET-01 | Buscar o cadastro de hospitais nos dados abertos | Administrador | Planejado |
| NET-02 | Escolher a unidade de trabalho | Todos os perfis | Protótipo |
| NET-03 | Configurar nome, setores e módulos da unidade | Administrador | Protótipo |
| NET-04 | Ver hospitais e clínicas na cidade em 3D | Gestor de leitos | Protótipo |
| NET-05 | Percorrer os setores em 3D | Todos os perfis | Protótipo |
| NET-06 | Ver o quarto por dentro, com os objetos | Enfermagem | Protótipo |

### Regulação entre hospitais (fase 2b)

| Código | Caso de uso | Quem | Situação |
|---|---|---|---|
| REG-01 | Pedir vaga a outro hospital, com prazo de resposta | Gestor de leitos | Planejado |
| REG-02 | Aceitar ou recusar o pedido, com motivo | Gestor de leitos do destino | Planejado |
| REG-03 | Avisar que o prazo de resposta está acabando | Sistema | Planejado |
| REG-04 | Registrar a vaga zero, com quem decidiu e por quê | Médico regulador | Planejado |
| REG-05 | Receber paciente da regulação em leito do SUS de hospital particular | Gestor de leitos | Planejado |
| REG-06 | Gerar e validar um registro RIRA com dados sintéticos | Sistema | Planejado |

### Filas do SUS (fase 5)

| Código | Caso de uso | Quem | Situação |
|---|---|---|---|
| QUE-01 | Consultar a posição pelo número do pedido | Cidadão | Protótipo |
| QUE-02 | Aceitar ou liberar uma vaga sem perder o lugar | Cidadão | Protótipo |
| QUE-03 | Escolher como ser avisado: mensagem, ligação ou visita | Cidadão | Protótipo |
| QUE-04 | Oferecer a vaga liberada à próxima pessoa, com o motivo | Equipe de regulação | Protótipo |
| QUE-05 | Ver pedidos perto do prazo da lei | Equipe de regulação | Protótipo |
| QUE-06 | Conferir pedidos repetidos ou desatualizados | Equipe de regulação | Protótipo |
| QUE-07 | Estimar quanto tempo a fila leva | Equipe de regulação | Protótipo |

### IA de gestão (fase 3)

| Código | Caso de uso | Quem | Situação |
|---|---|---|---|
| MAI-01 | Perguntar à AIDA sobre leitos e etapas, só leitura | Todos os perfis | Protótipo |
| MAI-02 | Recusar pergunta de saúde e indicar um profissional | Sistema | Protótipo |
| MAI-03 | Ver a previsão de ocupação, com a margem de erro | Gestor de leitos | Planejado |
| MAI-04 | Comparar a previsão com a regra simples | Administrador | Planejado |

### Clínica (fase 5)

| Código | Caso de uso | Quem | Situação |
|---|---|---|---|
| CLI-01 | Pedir exames | Médico | Protótipo |
| CLI-02 | Escrever e assinar a receita, com alerta de alergia | Médico | Protótipo |
| CLI-03 | Liberar um resultado de laboratório | Médico | Protótipo |
| CLI-04 | Ver regiões marcadas no exame e assinar o laudo | Médico | Protótipo |
| CLI-05 | Ler a embalagem por foto e conferir o remédio | Farmácia | Protótipo |
| CLI-06 | Controlar o estoque | Farmácia | Protótipo |
| CLI-07 | Confirmar consulta e passar a conversa para uma pessoa | Recepção | Protótipo |
| CLI-08 | Configurar horário e atendentes do WhatsApp | Administrador | Protótipo |
| CLI-09 | Acompanhar pagamentos e contas do mês | Administrador | Protótipo |
| CLI-10 | Ver consultas, exames e receitas liberados | Paciente | Protótipo |
| CLI-11 | Autorizar ou recusar o uso de IA | Paciente | Protótipo |
| CLI-12 | Ligar ou desligar um modelo de IA | Administrador | Protótipo |

### Financeiro (fase 5)

| Código | Caso de uso | Quem | Situação |
|---|---|---|---|
| FIN-01 | Abrir a conta da internação e somar as diárias pelo histórico do leito | Sistema | Planejado |
| FIN-02 | Conferir a conta e ver o que falta antes de enviar | Financeiro | Protótipo |
| FIN-03 | Enviar a conta ao plano ou gerar o registro do SUS, simulado | Financeiro | Protótipo |
| FIN-04 | Contestar ou aceitar uma glosa, com motivo | Financeiro | Protótipo |
| FIN-05 | Registrar o pagamento de uma conta | Financeiro | Protótipo |
| FIN-06 | Cobrar o particular por uma empresa de pagamento | Financeiro | Planejado |
| FIN-07 | Registrar despesas e contas a pagar por área | Financeiro | Planejado |
| FIN-08 | Fechar o mês e corrigir só com novo lançamento | Financeiro | Planejado |

### Custos do hospital (fase 5)

| Código | Caso de uso | Quem | Situação |
|---|---|---|---|
| CST-01 | Ver o custo por área e por diária | Financeiro | Protótipo |
| CST-02 | Comparar o custo de cada área com o orçamento | Financeiro | Protótipo |
| CST-03 | Calcular o custo do leito parado e simular uma espera menor | Gestor de leitos | Protótipo |
| CST-04 | Ver o custo do sistema por módulo e por internação | Administrador | Protótipo |

### Telemedicina (fase 5)

| Código | Caso de uso | Quem | Situação |
|---|---|---|---|
| TEL-01 | Autorizar o vídeo e testar a câmera | Paciente | Protótipo |
| TEL-02 | Pedir consulta presencial a qualquer momento | Paciente | Protótipo |
| TEL-03 | Atender por vídeo, com prontuário e medidas | Médico | Protótipo |
| TEL-04 | Indicar consulta presencial | Médico | Protótipo |
| TEL-05 | Assinar o registro e liberar o resumo | Médico | Protótipo |

### Estudo de IA clínica (depois da fase 1)

| Código | Caso de uso | Quem | Situação |
|---|---|---|---|
| CAI-01 | Consultar o protocolo e abrir a fonte | Médico | Planejado |
| CAI-02 | Ver o próximo exame previsto no protocolo | Médico | Planejado |
| CAI-03 | Escrever a própria avaliação antes da sugestão | Médico | Planejado |
| CAI-04 | Ver opções de tratamento do protocolo, sem dose | Médico | Planejado |
| CAI-05 | Aceitar, mudar ou rejeitar uma opção, com motivo | Médico | Planejado |
| CAI-06 | Não sugerir quando falta dado ou o caso está fora do protocolo | Sistema | Planejado |
| CAI-07 | Testar o módulo com sugestões erradas de propósito | Médico convidado | Planejado |
| CAI-08 | Desligar o módulo sem afetar o resto | Administrador | Planejado |

### Estudo do guia de enfermagem (depois da fase 1)

Só com pacientes fictícios. Condições e fontes: [nursing-care.md](../plans/nursing-care.md).

| Código | Caso de uso | Quem | Situação |
|---|---|---|---|
| NUR-01 | Consultar a biblioteca de cuidados e abrir a fonte | Enfermagem | Planejado |
| NUR-02 | Ver cuidados propostos, com fonte e o que falta | Enfermeiro | Planejado |
| NUR-03 | Aceitar, mudar ou rejeitar a proposta, e prescrever | Enfermeiro | Planejado |
| NUR-04 | Ver como fazer o cuidado prescrito, em vídeo e passo a passo | Técnico de enfermagem | Planejado |
| NUR-05 | Checar o cuidado feito e anotar | Técnico de enfermagem | Planejado |
| NUR-06 | Corrigir e assinar o rascunho da passagem de plantão | Enfermeiro | Planejado |
| NUR-07 | Não propor quando falta dado ou o caso está fora da biblioteca | Sistema | Planejado |
| NUR-08 | Revisar um cuidado antes de ele entrar na biblioteca | Enfermeiro | Planejado |

### Custo e suporte do software (com a nuvem)

Não é tela do hospital. Regras em [platform-operations.md](../plans/platform-operations.md).

| Código | Caso de uso | Quem | Situação |
|---|---|---|---|
| ADM-01 | Ver o gasto na nuvem por ambiente e por módulo | Quem desenvolve | Protótipo |
| ADM-02 | Receber aviso quando o gasto do mês chegar ao valor combinado | Quem desenvolve | Protótipo |
| ADM-03 | Comparar o custo estimado com o real | Quem desenvolve | Protótipo |
| ADM-04 | Desligar a demonstração na hora marcada ou na hora | Quem desenvolve | Protótipo |
| ADM-05 | Ver serviços, versões e entregas em uma tela | Quem desenvolve | Protótipo |
| ADM-06 | Receber a causa provável de um problema, com evidência | Quem desenvolve | Protótipo |
| ADM-07 | Aprovar ou recusar a correção proposta | Quem desenvolve | Protótipo |
| ADM-08 | Desligar o agente e consultar o que foi decidido | Quem desenvolve | Protótipo |

## 3. Casos principais da fase 1

Os outros seguem as mesmas regras. Estados e mudanças permitidas: [bed-states.md](bed-states.md).

### BED-06: internar um paciente em um leito

- **Quem:** Gestor de leitos
- **Antes:** O leito está livre ou reservado para este paciente. O paciente não tem outra internação aberta.
- **Pronto quando:** 50 pedidos simultâneos pelo mesmo leito geram 1 ocupação e 49 conflitos.

1. O gestor escolhe o paciente e o leito.
2. O sistema confere estado, bloqueio e alertas.
3. O sistema grava a internação, a ocupação e o histórico de uma só vez.
4. O leito passa a ocupado.

Se algo muda:

- Outra pessoa ocupou o leito antes: o sistema recusa e mostra outros leitos.
- Há alerta de sexo do quarto ou especialidade: segue com justificativa (BED-07), ou é impedido se o hospital configurou assim.

### BED-08: reservar um leito, com motivo e prazo

- **Quem:** Gestor de leitos
- **Antes:** O leito está livre.
- **Pronto quando:** Reserva vencida nunca segura o leito, mesmo sem rotina automática.

1. O gestor informa paciente e motivo.
2. O sistema propõe 2 horas de prazo, que podem mudar até 24 horas.
3. O leito passa a reservado.

Se algo muda:

- O prazo vence: a reserva deixa de valer no horário (BED-10).
- Outro paciente precisa do leito: o gestor cancela a reserva atual, com motivo (BED-09).

### BED-13: concluir ou cancelar a transferência

- **Quem:** Gestor de leitos
- **Antes:** O pedido foi aprovado e o destino está reservado.
- **Pronto quando:** Uma falha no meio não muda nenhum dos dois leitos.

1. O paciente chega ao destino.
2. O gestor conclui a transferência.
3. O sistema encerra a ocupação antiga e abre a nova de uma só vez.
4. O leito de origem passa a aguardando limpeza.

Se algo muda:

- A reserva venceu antes do início: o pedido volta para pendente.
- O gestor cancela: o destino é liberado e o paciente continua na origem.

### BED-16: confirmar a saída do paciente, com motivo

- **Quem:** Enfermagem
- **Antes:** O paciente está no leito. Para saída por alta, a alta já foi dada.
- **Pronto quando:** Todo motivo leva o leito a aguardando limpeza, nunca a livre.

1. A enfermagem informa o motivo: alta, desistência do tratamento, evasão, transferência ou óbito.
2. O sistema encerra a internação e a ocupação.
3. O sistema cria a tarefa de limpeza.

Se algo muda:

- Motivo alta, sem alta dada: o sistema explica o que falta.

### BED-19: liberar o leito ou reprovar a limpeza

- **Quem:** Enfermagem
- **Antes:** A limpeza foi concluída.
- **Pronto quando:** Nenhum leito passa de ocupado direto para livre.

1. A enfermagem confere o leito.
2. Libera o leito, que passa a livre.

Se algo muda:

- Reprova, com motivo: a tarefa volta para a fila da limpeza.

### BED-20: bloquear um leito, com motivo

- **Quem:** Gestor de leitos
- **Antes:** O leito não está ocupado nem reservado.
- **Pronto quando:** Ao desbloquear (BED-21), o leito sempre passa por limpeza.

1. O gestor informa o motivo: manutenção, isolamento, falta temporária de equipe ou outro.
2. O leito passa a bloqueado e a limpeza aberta é cancelada.

Se algo muda:

- Há paciente: ele é transferido antes.
- Há reserva: ela é cancelada antes.

## 4. Pedido de vaga entre hospitais

### REG-01: pedir vaga a outro hospital, com prazo de resposta

Fluxo desenhado: [pedido de vaga entre hospitais](../diagrams/bpmn/inter-hospital-request.png).

- **Quem:** Gestor de leitos
- **Antes:** O paciente precisa de um recurso que o hospital não tem ou não tem livre.
- **Pronto quando:** Todo pedido termina com resposta, horário e motivo registrados.

1. O gestor descreve o recurso necessário e a urgência informada pelo médico.
2. O sistema mostra unidades com esse recurso, sem indicar a melhor.
3. O gestor envia o pedido, com prazo de resposta.
4. O destino aceita ou recusa, com motivo (REG-02).
5. Aceito, o leito de destino fica reservado.

Se algo muda:

- O prazo está acabando: o sistema avisa os dois lados (REG-03).
- Há risco de morte: o médico regulador pode usar a vaga zero, e o registro guarda quem decidiu (REG-04).

## 5. Opções de tratamento com aprovação médica

Estudo com pacientes fictícios. Condições e evidências: [clinical-ai.md](../plans/clinical-ai.md).

### CAI-04: ver opções de tratamento do protocolo, sem dose

- **Quem:** Médico
- **Antes:** O paciente fictício autorizou o uso de IA (CLI-11), e o médico já escreveu a própria avaliação (CAI-03).
- **Pronto quando:** Nenhuma opção aparece sem fonte, e nada chega ao paciente sem a ação do médico.

1. Uma regra escrita, tirada do protocolo, escolhe as opções possíveis.
2. A IA localiza e resume o trecho que justifica cada opção.
3. A tela mostra fonte, dados usados, o que falta e contraindicações.
4. O médico aceita, muda ou rejeita, com motivo, e assina (CAI-05).
5. O registro guarda sugestão, decisão e versões do protocolo e do modelo.

Se algo muda:

- Falta um dado ou o caso está fora do protocolo: o sistema não sugere (CAI-06).
- O paciente recusou a IA: o módulo não abre.

## 6. Regras que valem para todos

1. Toda mudança registra quem fez, quando e por quê.
2. O histórico não é apagado. Um erro é corrigido com um novo registro.
3. Tudo funciona pelo teclado, e nenhum estado depende só da cor.
4. Número simulado sempre tem aviso.
5. Cada perfil acessa só o que precisa. A partir da fase 2, o servidor confere.
6. Pacientes são fictícios.

## 7. O que não é caso de uso

- IA que ordena pacientes ou fecha diagnóstico.
- IA que informa diagnóstico ou tratamento direto ao paciente.
- Indicar o melhor hospital para uma doença.
- Acessar a CROSS ou o SIRESP sem autorização.
- Usar os estudos de IA clínica ou de enfermagem em atendimento real.
- IA que prescreve um cuidado sem a decisão do enfermeiro.
