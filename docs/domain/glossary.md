# Glossário

> Situação: aprovado para a fase 1 em 26/dez/2026. Revisado em 27/dez/2026 com tipos de leito e motivos de saída.
> A coluna "No código" é o nome usado em classes, tabelas e rotas.

## Lugar

| Termo | No código | Significado |
|---|---|---|
| Hospital | `Hospital` | Unidade física que tem andares e áreas |
| Andar | `Floor` | Piso do hospital |
| Área | `Department` | Setor dentro de um andar, como UTI ou enfermaria |
| Quarto | `Room` | Espaço com um ou mais leitos. Fica em uma área |
| Leito | `Bed` | Lugar onde um paciente fica internado. É a unidade que o sistema controla |
| Tipo do leito | `kind` | Internação, observação ou extra. Muda a contagem, não o ciclo |
| Leito extra | `extra` | Cama ou maca ativada quando falta leito. Vazio, não conta como livre |
| Lado do corredor | `corridor_side` | Esquerdo ou direito. Usado para desenhar o mapa |
| Ordem | `position` | Sequência do quarto no corredor ou do leito no quarto. Usada para desenhar o mapa |
| Mapa de leitos | `BedMap` | Desenho esquemático de um andar, montado a partir do cadastro. Não é a planta real |

## Paciente e internação

| Termo | No código | Significado |
|---|---|---|
| Paciente | `Patient` | Pessoa internada. Neste projeto, sempre fictícia |
| Pedido de leito | `BedRequest` | Paciente à espera de um leito em um hospital. Fecha quando o paciente é internado |
| Especialidade | `Specialty` | Tipo de cuidado: intensivo, clínico, cirúrgico ou pediátrico. A área pode ter uma, e o pedido pode precisar de uma |
| Gênero informado | `Gender` | Dito pelo paciente: feminino, masculino, outro ou não informado |
| Internação | `Admission` | Período entre a entrada e a saída do paciente. Pode passar por vários leitos |
| Ocupação | `BedOccupancy` | Período em que uma internação usou um leito. Trocar de leito encerra uma ocupação e abre outra |
| Alta prevista | `expected_discharge_date` | Data estimada da alta. É informação da internação e não muda o estado do leito |
| Alta dada | `discharge_ordered_at` | Momento em que a alta foi registrada. O paciente ainda pode estar no leito |
| Desistência do tratamento | `withdrawal` | Saída por decisão do paciente, sem autorização médica e com aviso à equipe. Também chamada de alta a pedido |
| Saída | `closed_at` | Momento em que o paciente deixou o leito. Encerra a internação e a ocupação |
| Motivo da saída | `departure_reason` | Alta, desistência do tratamento, evasão, transferência para outro hospital ou óbito |

## Operação

| Termo | No código | Significado |
|---|---|---|
| Reserva | `BedReservation` | Leito separado para um paciente por tempo limitado, com motivo |
| Bloqueio | `BedBlock` | Leito fora de uso, com motivo: manutenção, isolamento, falta temporária de equipe ou outro |
| Tarefa de limpeza | `CleaningTask` | Pedido para limpar um leito. É criada pelo sistema quando o leito precisa de limpeza |
| Liberação | `release` | Conferência da enfermagem que devolve o leito limpo ao uso |
| Transferência de leito | `BedTransfer` | Mudança de um paciente internado para outro leito do mesmo hospital. Ir para outro hospital é uma saída |
| Alerta de compatibilidade | `CompatibilityWarning` | Aviso de que o leito pode não ser adequado. Permite seguir com justificativa |
| Evento de auditoria | `AuditEvent` | Registro de quem fez o quê, quando e em qual leito. Não é alterado nem apagado |

## Perfis

| Perfil | No código | O que faz |
|---|---|---|
| Gestor de leitos | `bed_manager` | Escolhe o leito, reserva, bloqueia e aprova transferências |
| Enfermagem | `nursing` | Registra alta e saída, e libera o leito depois da limpeza |
| Limpeza | `cleaning` | Inicia e conclui a limpeza |
| Sistema | `system` | Não é uma pessoa. Aparece no histórico quando o prazo de uma reserva acaba |
| Administrador | `admin` | Mantém o cadastro de andares, áreas, quartos e leitos |

Na fase 1, os perfis são usuários fictícios fixos. O login chega na fase 2.

## Termos que não devem ser confundidos

- **Alta dada e saída:** a alta autoriza o paciente a ir embora; a saída libera o leito para limpeza.
- **Desistência e evasão:** nas duas o paciente sai sem autorização médica; na desistência, ele avisa a equipe.
- **Limpeza e manutenção:** a limpeza faz parte do ciclo normal; a manutenção é motivo de bloqueio.
- **Reservado e ocupado:** no reservado, o paciente ainda não está no leito.
- **Vazio e livre:** um leito vazio pode estar sujo ou bloqueado. Só o livre pode receber paciente.
