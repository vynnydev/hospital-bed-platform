# Estados e regras do leito

> Situação: aprovado para a fase 1 em 26/dez/2026. As regras são hipóteses do projeto até a validação com um profissional de enfermagem.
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

Fluxos desenhados: [ciclo normal](../diagrams/bpmn/bed-cycle.png), [problemas](../diagrams/bpmn/bed-cycle-problems.png) e [transferência](../diagrams/bpmn/bed-transfer.png).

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

Toda saída tem um motivo: alta, transferência para outro hospital, evasão ou óbito. Só a saída por alta exige a alta dada antes.

## 4. Regras que nunca podem ser quebradas

1. Um leito tem no máximo **uma ocupação aberta**.
2. Uma internação ativa tem no máximo **uma ocupação aberta**.
3. Um leito tem no máximo **uma reserva ativa**.
4. Um paciente tem no máximo **uma internação aberta**.
5. Uma transferência acontece por inteiro ou não acontece.

O PostgreSQL garante as regras 1 a 4 com restrições únicas, e a regra 5 com uma transação. A aplicação também confere, para dar uma mensagem clara, mas a garantia é do banco.

## 5. Reserva

- Precisa de paciente, motivo e prazo.
- O prazo padrão é configurável. O valor ainda será definido com a enfermagem.
- Vale a primeira reserva confirmada. Para dar o leito a outro paciente, o gestor cancela a atual, com motivo.
- Uma reserva vencida deixa de valer no horário, mesmo que nenhuma rotina tenha rodado ainda. Quem consulta ou usa o leito já o encontra livre.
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

- Aprovar reserva o leito de destino.
- Se a reserva vencer antes do início, o pedido volta para pendente, para escolher outro leito.
- Em andamento, a reserva do destino não vence.
- Cancelar depois de aprovada libera o destino. O paciente continua no leito de origem.
- Transferência para outro hospital é uma saída, não uma transferência entre leitos.

## 7. Leito livre que pode não servir

| Situação | Efeito |
|---|---|
| Manutenção | Impede: o leito está bloqueado |
| Isolamento | Impede: os outros leitos do quarto são bloqueados pelo gestor |
| Sexo do quarto | Alerta: permite seguir com justificativa |
| Especialidade da área | Alerta: permite seguir com justificativa |
| Convênio | Fora da fase 1 |

A justificativa fica na auditoria. O sistema mostra os leitos compatíveis, mas a escolha é sempre de uma pessoa.

## 8. A confirmar com a enfermagem

1. Quem escolhe o leito e quem registra a chegada do paciente?
2. Quem libera o leito depois da limpeza? A conferência existe mesmo?
3. Um leito desbloqueado sempre passa por limpeza?
4. Quanto tempo dura uma reserva, e quem decide uma disputa?
5. Sexo do quarto e especialidade impedem ou só alertam?
6. Como funciona o isolamento num quarto com mais de um leito?
7. Os motivos de saída estão completos?
8. Quem pede a transferência de leito?
9. Qual é o tempo esperado para cada etapa, da alta ao leito livre?
