# 0005. Ocupação única garantida pelo banco

- **Situação:** aceita em 29/12/2026
- **Relacionada:** [0001](0001-gateway-and-services.md), [0007](0007-audit-with-fictional-users.md)

## Contexto

Dois gestores podem escolher o mesmo leito no mesmo instante. Se os dois pedidos lerem "livre" antes de qualquer um gravar, o leito recebe dois pacientes. Conferir o estado no código não basta.

## Decisão

Internar é uma transação só, com duas proteções:

1. **Trava.** A operação trava o quarto, o leito e o pedido de leito, sempre nessa ordem. Só depois confere as regras.
2. **Índice único parcial.** O PostgreSQL recusa uma segunda linha aberta, mesmo que o código tenha um erro.

| Índice | O que garante |
|---|---|
| `uq_bed_occupancies_open_bed` | Uma ocupação aberta por leito |
| `uq_bed_occupancies_open_admission` | Uma ocupação aberta por internação |
| `uq_admissions_open_patient` | Uma internação aberta por paciente |
| `uq_bed_requests_open_patient` | Um pedido de leito aberto por paciente |
| `uq_bed_blocks_open_bed` | Um bloqueio aberto por leito |
| `uq_cleaning_tasks_open_bed` | Uma tarefa de limpeza aberta por leito |
| `uq_bed_reservations_open_bed` | Uma reserva aberta por leito |
| `uq_bed_reservations_open_request` | Uma reserva aberta por pedido de leito |
| `uq_bed_transfers_open_admission` | Uma transferência de leito aberta por internação |

O quarto entra na trava por causa do alerta de gênero, que depende de quem está nos outros leitos. Sem ela, um homem e uma mulher entram juntos no mesmo quarto e ninguém vê o alerta. Nenhum índice cobre esse caso.

## Comparação

| Critério | Trava e índice | Só o índice | Só a trava | Trava no Redis |
|---|---|---|---|---|
| Dois pacientes no leito | Impossível | Impossível | Possível, se uma rota esquecer a trava | Possível, se a trava vencer antes do fim |
| Alerta do quarto | Correto | Pode falhar na disputa | Correto | Correto enquanto a trava valer |
| Espera na disputa | Os pedidos do mesmo quarto entram em fila | Só quem disputa o mesmo leito | Igual à primeira | Igual à primeira |
| Peça a mais para manter | Nenhuma | Nenhuma | Nenhuma | Um serviço novo |

## Consequências

- Quem perde recebe `409` com o motivo: leito indisponível ou paciente já internado.
- Pedidos para o mesmo quarto esperam uns pelos outros. Quartos diferentes não se afetam.
- Toda operação nova que mudar um leito segue a mesma ordem de travas, para uma não prender a outra.
- O gateway não repete a internação. Se a resposta não chegar, ele devolve `RESULT_UNKNOWN`, e a tela consulta o leito antes de tentar de novo.

- Nenhum índice impede um leito ocupado e bloqueado ao mesmo tempo, porque são tabelas diferentes. Essa regra depende da trava, usada tanto para internar quanto para bloquear.
- Nenhuma restrição garante que um leito à espera de limpeza tenha uma tarefa. As duas mudanças são gravadas na mesma transação, e os testes conferem isso depois de cada disputa.
- As operações de alta e saída recebem a internação. O serviço acha o leito, trava e lê a internação de novo: se o paciente já saiu ou mudou de leito, recusa.
- O banco só aceita uma internação encerrada com o motivo da saída.
- O leito nunca guarda "reservado": o estado é calculado pela reserva aberta e pelo relógio do banco, lido depois da trava. Uma restrição recusa esse valor no leito. Em troca, toda consulta nova do estado precisa usar o mesmo cálculo.
- As reservas são a última trava, sempre na ordem do id. Quem reserva para um paciente pode precisar encerrar uma reserva vencida de outro leito, e essa ordem evita que duas operações se prendam.
- Nenhum índice impede internar outra pessoa em um leito reservado. Essa regra depende da trava.
- Aprovar, iniciar e concluir uma transferência de leito envolvem dois leitos. A operação trava os dois quartos por ordem de id e, depois, os dois leitos por ordem de id. Assim, duas transferências cruzadas não se prendem.
- Toda mudança em uma transferência trava o leito onde o paciente está. Por isso, aprovar, concluir, cancelar e registrar a saída nunca correm juntos para o mesmo paciente.
- Nenhum índice garante que os dois leitos mudem juntos ao concluir uma transferência de leito. Isso depende da transação, e um teste força uma falha em cada passo.
- Com o paciente a caminho, a reserva do destino vale mesmo depois do prazo. A regra fica em `Reservation.is_active` e `current_state`, mas `list_active` a repete em SQL: quem mudar uma precisa mudar a outra.
- A reserva do destino usa o pedido que deu origem à internação. O índice de uma reserva por pedido continua valendo para quem está internado.

## Como foi provado

`tests/integration/test_admissions.py`, com PostgreSQL de verdade e uma conexão para cada pedido:

- 50 pedidos pelo mesmo leito: 1 ocupação, 49 conflitos e 1 evento de auditoria.
- O mesmo teste sem a trava, só com o índice: mesmo resultado.
- Um paciente e vários leitos: uma internação.
- Dois gêneros disputando o mesmo quarto: um entra e o outro recebe o alerta.

Em `tests/integration/test_blocks.py`:

- Internar e bloquear o mesmo leito ao mesmo tempo: só um consegue.
- 20 bloqueios do mesmo leito, com a trava e só com o índice: um bloqueio e um evento.

Em `tests/integration/test_cleaning.py`, liberar contra reprovar, iniciar contra bloquear e liberar contra internar.

Em `tests/integration/test_discharge.py`:

- 20 confirmações da mesma saída: uma saída, uma tarefa de limpeza e um evento.
- O mesmo teste sem a trava, só com o índice, em 10 tentativas: uma saída.
- Sair contra cancelar a alta: só um consegue. Sair contra internar outro paciente: ninguém entra antes da limpeza.
- Pacientes do mesmo quarto saindo juntos: todos saem.

Em `tests/integration/test_reservations.py`:

- 20 reservas do mesmo leito: uma vale. Sem a trava, só com o índice, em 10 tentativas: também uma.
- Reservar contra internar outra pessoa e contra bloquear: só um consegue.
- Cancelar contra internar o paciente da reserva: ela termina uma vez só.
- Dois pacientes com reservas vencidas, cada um reservando o leito do outro: os dois conseguem.

Em `tests/integration/test_transfers.py`:

- 20 pedidos de transferência para o mesmo paciente: um vale. Sem a trava, só com o índice, em 10 tentativas: também um.
- 11 aprovações para o mesmo destino, de pacientes diferentes: uma vale.
- Aprovar contra rejeitar, desistir e internar outra pessoa no destino: só um consegue.
- Dois pacientes, cada um indo para o quarto do outro: os dois conseguem.
- Sair contra aprovar e cancelar: a saída vale, e nenhum leito fica reservado.

Em `tests/integration/test_bed_change.py`:

- 20 conclusões da mesma transferência: uma troca, uma tarefa de limpeza e um evento.
- Concluir contra cancelar: só um consegue. Concluir contra sair: o leito que vai para a limpeza é onde o paciente estava.
- Dois pacientes trocando de quarto ao mesmo tempo: os dois chegam.
- Uma falha em cada passo da conclusão: os dois leitos ficam como estavam.
- Um trajeto mais longo que o prazo: o destino continua reservado no mapa, no leito e nas listas.

## Quando rever

- Se a fila por quarto ficar lenta em uso real.
- Se leitos do mesmo quarto passarem a ficar em bancos diferentes.
