# Estados e regras do leito

> Situação: aprovado para a fase 1 em 26/dez/2026. Revisado em 27/dez/2026 com tipos de leito, motivos de saída e decisões do projeto.
> Os termos estão definidos em [glossary.md](glossary.md).

## 1. Estados

Um leito está sempre em exatamente um estado.

| Estado | No código | Significado | Pode receber paciente? |
|---|---|---|---|
| Livre | `available` | Limpo, conferido e sem reserva | Sim |
| Reservado | `reserved` | Separado para um paciente | Só o paciente da reserva |
| Ocupado | `occupied` | Há um paciente internado nele | Não |
| Aguardando limpeza | `awaiting_cleaning` | Vazio, com tarefa de limpeza na fila | Não |
| Em limpeza | `cleaning` | A equipe está limpando | Não |
| Aguardando liberação | `awaiting_release` | Limpo, à espera da conferência | Não |
| Bloqueado | `blocked` | Fora de uso, com motivo registrado | Não |

"Alta prevista" e "alta dada" são informações da internação. Com elas, o leito continua ocupado.

## 2. Mudanças de estado

| De | Para | Ação | Quem | Efeito na mesma transação |
|---|---|---|---|---|
| Livre | Ocupado | Internar | Gestor de leitos | Abre a internação e a ocupação |
| Livre | Reservado | Reservar | Gestor de leitos | Cria a reserva com prazo e motivo |
| Reservado | Ocupado | Internar ou concluir transferência | Gestor de leitos | Cumpre a reserva e abre a ocupação |
| Reservado | Livre | Cancelar reserva | Gestor de leitos | Encerra a reserva com motivo |
| Reservado | Livre | Vencer o prazo | Sistema | Encerra a reserva como vencida |
| Ocupado | Aguardando limpeza | Confirmar saída | Enfermagem | Encerra a internação e a ocupação; cria a tarefa de limpeza |
| Ocupado | Aguardando limpeza | Concluir transferência (leito de origem) | Gestor de leitos | Encerra a ocupação antiga, abre a nova e cria a tarefa de limpeza |
| Aguardando limpeza | Em limpeza | Iniciar limpeza | Limpeza | Registra o início |
| Em limpeza | Aguardando liberação | Concluir limpeza | Limpeza | Registra o fim |
| Aguardando liberação | Livre | Liberar | Enfermagem | Conclui a tarefa |
| Aguardando liberação | Aguardando limpeza | Reprovar limpeza | Enfermagem | Reabre a tarefa com motivo |
| Livre, Aguardando limpeza, Em limpeza ou Aguardando liberação | Bloqueado | Bloquear | Gestor de leitos | Registra o motivo e cancela a tarefa de limpeza aberta |
| Bloqueado | Aguardando limpeza | Desbloquear | Gestor de leitos | Encerra o bloqueio e cria a tarefa de limpeza |

Fluxos desenhados: [ciclo normal](../diagrams/bpmn/bed-cycle.png), [problemas](../diagrams/bpmn/bed-cycle-problems.png), [transferência](../diagrams/bpmn/bed-transfer.png) e, para a fase 2, [alta com pendências](../diagrams/bpmn/planned-discharge.png).

Toda mudança grava também um evento de auditoria. Se a auditoria falhar, a mudança não acontece.

### O que é proibido

- Qualquer mudança que não esteja na tabela.
- Bloquear um leito ocupado: primeiro o paciente sai ou é transferido.
- Bloquear um leito reservado: primeiro a reserva é cancelada.
- Passar de ocupado direto para livre, sem limpeza e liberação.

## 3. Internação

| Situação | No código | O que vale |
|---|---|---|
| Ativa | `active` | Paciente no leito. A alta prevista pode mudar |
| Alta dada | `discharge_ordered` | Paciente ainda no leito. A alta pode ser cancelada e volta para ativa |
| Encerrada | `closed` | Paciente saiu. Não reabre: uma volta é uma nova internação |

Toda saída tem um motivo:

| Motivo | No código | Significado |
|---|---|---|
| Alta | `discharge` | O médico encerrou a internação. É a única que exige a alta dada antes |
| Desistência do tratamento | `withdrawal` | O paciente decide sair sem autorização médica e avisa a equipe. Também chamada de alta a pedido |
| Evasão | `evasion` | O paciente sai sem autorização e sem avisar |
| Transferência | `external_transfer` | Vai para outro hospital |
| Óbito | `death` | |

Nesta fase, toda internação parte de um pedido de leito aberto. A lista de espera mostra os pedidos por hora de chegada, mas a ordem não é prioridade: quem escolhe é uma pessoa.

## 4. Regras que nunca podem ser quebradas

1. Um leito tem no máximo **uma ocupação aberta**.
2. Uma internação ativa tem no máximo **uma ocupação aberta**.
3. Um leito tem no máximo **uma reserva ativa**, e um paciente também.
4. Um paciente tem no máximo **uma internação aberta**.
5. Uma transferência acontece por inteiro ou não acontece.

O PostgreSQL garante as regras 1 a 4 com restrições únicas, e a regra 5 com uma transação. A aplicação também confere, para dar uma mensagem clara, mas a garantia é do banco.

## 5. Reserva

- Precisa de paciente, motivo e prazo.
- O prazo padrão é de 2 horas, configurável por hospital (seção 9).
- Vale a primeira reserva confirmada. Para dar o leito a outro paciente, o gestor cancela a atual, com motivo.
- Uma reserva vencida deixa de valer no horário, mesmo que nenhuma rotina tenha rodado ainda. Quem consulta ou usa o leito já o encontra livre.
- Por isso, o estado "reservado" é calculado pelo prazo e nunca é gravado no leito. A exceção ao prazo é a transferência em andamento (seção 6). O vencimento entra no histórico na próxima ação que usar o leito ou o paciente, com a hora certa.
- Só o paciente da reserva pode ser internado no leito. Para ir a outro leito, a reserva é cancelada antes.
- Os alertas da seção 7 aparecem ao reservar. A justificativa só é pedida na internação, que confere tudo de novo.
- Não há prorrogação nesta fase: o gestor cancela e reserva de novo.
- Reserva com data futura, como a de uma cirurgia agendada, fica fora da fase 1.

## 6. Transferência entre leitos

| Situação | No código | Próximas |
|---|---|---|
| Pendente | `pending` | Aprovada, rejeitada ou cancelada |
| Aprovada | `approved` | Em andamento, cancelada ou pendente |
| Em andamento | `in_progress` | Concluída ou cancelada |
| Concluída | `completed` | Fim |
| Rejeitada | `rejected` | Fim |
| Cancelada | `cancelled` | Fim |

- É a troca de leito de um paciente internado, no mesmo hospital. Cada paciente tem um pedido aberto por vez.
- A enfermagem pede. O pedido guarda a especialidade de que o paciente precisa naquele momento, e o alerta da seção 7 compara com ela.
- Enquanto o pedido está pendente, a enfermagem pode desistir dele, com motivo. Ele passa a cancelado.
- O gestor de leitos aprova ou rejeita, inicia e conclui. Depois da aprovação, só ele cancela, com motivo.
- Aprovar reserva o leito de destino. O prazo segue a seção 5.
- A justificativa dos alertas da seção 7 é pedida ao aprovar. Ao iniciar, o sistema confere de novo e só pede outra se surgiu um alerta novo. Ao concluir, um alerta não impede: ele vai para o histórico.
- A reserva do destino não é cancelada sozinha: cancela-se a transferência.
- Se a reserva vencer antes do início, o pedido volta para pendente, para escolher outro leito. Vale o horário do prazo, mesmo que ninguém tenha aberto a tela.
- Em andamento, a reserva do destino não vence. O prazo continua gravado, mas deixa de valer em toda consulta, inclusive no mapa.
- Cancelar depois de aprovada libera o destino. O paciente continua no leito de origem ou, se já estava a caminho, volta para ele.
- Concluir muda os dois leitos de uma vez. A internação continua a mesma, com a alta prevista e a alta dada.
- A alta dada não impede a transferência, e a transferência não impede a alta.
- A saída do paciente vale sempre. Ela cancela a transferência aberta e libera o destino.
- Na limpeza do leito de origem, a espera conta desde o início do trajeto, quando o paciente saiu dele. Vale também quando ele sai do hospital durante o trajeto.
- Transferência para outro hospital é uma saída, não uma transferência entre leitos.

## 7. Leito livre que pode não servir

| Situação | Efeito |
|---|---|
| Manutenção ou falta temporária de equipe | Impede: o leito está bloqueado |
| Isolamento | Impede: os outros leitos do quarto são bloqueados pelo gestor |
| Sexo do quarto | Alerta: permite seguir com justificativa. O hospital pode escolher impedir |
| Especialidade da área | Alerta: permite seguir com justificativa. O hospital pode escolher impedir |
| Convênio | Fora da fase 1 |

Quando cada alerta aparece:

- **Sexo do quarto:** só entre feminino e masculino, comparando com quem já está no quarto. "Outro" e "não informado" não geram alerta, para ninguém precisar justificar o gênero de uma pessoa. Quarto vazio também não.
- **Especialidade:** quando a área tem uma e o pedido precisa de outra. Se faltar uma das duas, não há alerta.
- **Outro hospital:** não é alerta. O pedido e o leito precisam ser do mesmo hospital, sem exceção.

A justificativa fica na auditoria. O sistema mostra os leitos compatíveis, mas a escolha é sempre de uma pessoa.

## 8. Tipos de leito

| Tipo | No código | Para que serve | Como conta |
|---|---|---|---|
| Internação | `inpatient` | Paciente internado | Conta na capacidade e na ocupação |
| Observação | `observation` | Permanência de até 24 horas | Fica fora da taxa de ocupação. Depois de 24 horas com o mesmo paciente, passa a contar como extra em uso |
| Extra | `extra` | Cama ou maca ativada quando falta leito | Conta só enquanto está ocupado |

- Os três tipos seguem o mesmo ciclo da seção 1, com as mesmas regras da seção 4.
- Um leito extra vazio não aparece no total de leitos livres.
- O leito de observação mostra há quanto tempo o paciente está nele. O alerta automático de 24 horas chega na fase 2.

`taxa de ocupação = ocupados ÷ (leitos de internação − bloqueados + extras em uso)`

Os extras em uso entram também nos ocupados. Se não houver leito na conta, a tela mostra "sem dados".

Os termos seguem a [Portaria 312/2002](https://www.cff.org.br/userfiles/file/portarias/312.pdf), que padroniza o censo hospitalar.

### Números de um período

`tempo médio de internação = pacientes-dia ÷ saídas`

`giro de leitos = saídas ÷ leitos operacionais`

- **Paciente-dia**: um paciente internado durante um dia. O dia da saída só conta se for o mesmo da internação.
- **Saídas**: alta, desistência do tratamento, evasão, transferência para outro hospital e óbito. Transferência interna não é saída.
- **Leitos operacionais**: os de internação sem os bloqueados, mais os extras em uso. No período, é a média por dia.
- **Observação**: fica fora das duas contas. Sem saída ou sem leito na conta, a tela mostra "sem dados".
- Em período curto, o tempo médio oscila mais. A Portaria recomenda períodos maiores.

Fontes: tempo médio, paciente-dia e saída na Portaria 312/2002, itens 3.2, 2.3.3 e 2.1.5. Ela não define o giro: a fórmula vem das [diretrizes da Secretaria da Saúde do Espírito Santo](https://saude.es.gov.br/Media/sesa/Convenios/Diretrizes%20para%20Padronização%20de%20Nomenclatura%20e%20Indicadores%20do%20Monitoramento%20Assistencial.pdf), item 8.1.4. Nenhum dos números tem meta aprovada.

## 9. Decisões do projeto

Estas regras variam de um hospital para outro. Os valores são escolhas nossas, não de uma norma.

| Assunto | Decisão | O hospital pode mudar? |
|---|---|---|
| Quem escolhe o leito e registra a chegada | Gestor de leitos | Não na fase 1 |
| Quem libera depois da limpeza | Enfermagem, sempre com conferência | Não na fase 1 |
| Leito novo no cadastro | Começa livre: só se cadastra um leito pronto para uso | Não na fase 1 |
| Leito desbloqueado | Sempre passa por limpeza | Não |
| Reservas de um paciente | Uma ativa por vez | Não na fase 1 |
| Motivo da reserva e do cancelamento | Texto livre e obrigatório, sem dado pessoal nem de saúde | Não na fase 1 |
| Prazo da reserva | 2 horas. O gestor pode informar outro, até 24 horas | Sim, o padrão e o limite |
| Disputa por um leito | O gestor decide e registra o motivo | Não |
| Sexo do quarto e especialidade | Alerta, com justificativa para seguir. Vale o gênero informado pelo paciente | Sim: alertar ou impedir |
| Isolamento em quarto com mais de um leito | O gestor bloqueia os outros leitos | Não na fase 1 |
| Quem pede a transferência de leito | Enfermagem pede, gestor aprova | Não na fase 1 |
| Justificativa na transferência de leito | Ao aprovar. Ao iniciar, só para alerta novo | Não na fase 1 |
| Saída com transferência aberta | A saída vale e cancela a transferência | Não |
| Ordem da fila de limpeza | Quem espera há mais tempo desde a saída do paciente vem antes. Leito desbloqueado conta desde o desbloqueio. Limpeza reprovada não volta para o fim da fila | Não na fase 1 |
| Tempo da limpeza reprovada | A etapa recomeça a contar na reprovação. O tempo total continua desde a saída | Não |
| Alta prevista | É opcional e só muda enquanto a alta não foi dada | Não na fase 1 |
| Cancelar a alta dada | Exige um motivo escrito | Não |
| Saída depois da alta dada | Pode ter outro motivo, como óbito ou evasão. Vale o que aconteceu | Não |
| Quem aparece no histórico | A pessoa e o perfil dela. Nunca só o nome da equipe | Não |
| Tempo esperado em cada etapa | Sem meta fixa. O sistema mede e mostra o tempo real | Sim, quando houver medidas |

Antes de um uso real, um profissional do hospital revisa esta tabela.
