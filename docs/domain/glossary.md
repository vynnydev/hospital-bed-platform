# Glossário

> Situação: aprovado para a fase 1 em 26/dez/2026. As definições são hipóteses do projeto até a validação com um profissional de enfermagem.
> A coluna "No código" é o nome usado em classes, tabelas e rotas.

## Lugar

| Termo | No código | Significado |
|---|---|---|
| Hospital | `Hospital` | Unidade física que tem andares e áreas |
| Andar | `Floor` | Piso do hospital |
| Área | `Department` | Setor dentro de um andar, como UTI ou enfermaria |
| Quarto | `Room` | Espaço com um ou mais leitos. Fica em uma área |
| Leito | `Bed` | Lugar onde um paciente fica internado. É a unidade que o sistema controla |
| Lado do corredor | `corridor_side` | Esquerdo ou direito. Usado para desenhar o mapa |
| Ordem | `position` | Sequência do quarto no corredor ou do leito no quarto. Usada para desenhar o mapa |
| Mapa de leitos | `BedMap` | Desenho esquemático de um andar, montado a partir do cadastro. Não é a planta real |

## Paciente e internação

| Termo | No código | Significado |
|---|---|---|
| Paciente | `Patient` | Pessoa internada. Neste projeto, sempre fictícia |
| Internação | `Admission` | Período entre a entrada e a saída do paciente. Pode passar por vários leitos |
| Ocupação | `BedOccupancy` | Período em que uma internação usou um leito. Trocar de leito encerra uma ocupação e abre outra |
| Alta prevista | `expected_discharge_date` | Data estimada da alta. É informação da internação e não muda o estado do leito |
| Alta dada | `discharge_ordered_at` | Momento em que a alta foi registrada. O paciente ainda pode estar no leito |
| Saída | `departed_at` | Momento em que o paciente deixou o leito. Encerra a internação e a ocupação |

## Operação

| Termo | No código | Significado |
|---|---|---|
| Reserva | `BedReservation` | Leito separado para um paciente por tempo limitado, com motivo |
| Bloqueio | `BedBlock` | Leito fora de uso, com motivo: manutenção, isolamento ou outro |
| Tarefa de limpeza | `CleaningTask` | Pedido para limpar um leito. É criada pelo sistema quando o leito precisa de limpeza |
| Liberação | `release` | Conferência da enfermagem que devolve o leito limpo ao uso |
| Transferência | `BedTransfer` | Mudança de um paciente internado para outro leito do mesmo hospital |
| Alerta de compatibilidade | `CompatibilityWarning` | Aviso de que o leito pode não ser adequado. Permite seguir com justificativa |
| Evento de auditoria | `AuditEvent` | Registro de quem fez o quê, quando e em qual leito. Não é alterado nem apagado |

## Perfis

| Perfil | No código | O que faz |
|---|---|---|
| Gestor de leitos | `bed_manager` | Escolhe o leito, reserva, bloqueia e aprova transferências |
| Enfermagem | `nursing` | Registra alta e saída, e libera o leito depois da limpeza |
| Limpeza | `cleaning` | Inicia e conclui a limpeza |
| Administrador | `admin` | Mantém o cadastro de andares, áreas, quartos e leitos |

Na fase 1, os perfis são usuários fictícios fixos. O login chega na fase 2.

## Termos que não devem ser confundidos

- **Alta dada e saída:** a alta autoriza o paciente a ir embora; a saída libera o leito para limpeza.
- **Limpeza e manutenção:** a limpeza faz parte do ciclo normal; a manutenção é motivo de bloqueio.
- **Reservado e ocupado:** no reservado, o paciente ainda não está no leito.
- **Vazio e livre:** um leito vazio pode estar sujo ou bloqueado. Só o livre pode receber paciente.
