# 0007. Auditoria com usuários fictícios antes do login

- **Situação:** aceita em 29/12/2026
- **Relacionada:** [0005](0005-one-occupancy-guaranteed-by-the-database.md)

## Contexto

Toda mudança de leito precisa dizer quem fez, o quê e quando. O login só chega na fase 2. Esperar por ele deixaria as primeiras internações sem histórico.

## Decisão

Gravar a auditoria desde a primeira internação, com usuários fictícios fixos: um gestor de leitos, um da limpeza e um da enfermagem, que registra a alta e a saída e libera o leito.

- O evento é gravado **na mesma transação** da mudança. Se a auditoria falhar, a mudança não acontece.
- Um evento não pode ser alterado nem apagado. Um gatilho no banco recusa.
- O evento de internar guarda leito, internação, alertas e justificativa. O de bloquear guarda leito, motivo e detalhe, sem internação. Os da limpeza guardam a tarefa e o motivo da reprovação. Os da alta guardam a internação e, conforme o caso, a data anterior e a nova, o motivo do cancelamento ou o motivo da saída com a tarefa criada. Os da reserva guardam a reserva, o pedido de leito, o motivo e o prazo. Os da transferência de leito guardam a internação, o pedido e, conforme o caso, a reserva, o prazo, os alertas, a justificativa, o motivo do fim, o da saída do paciente ou a tarefa de limpeza criada na conclusão. Nenhum guarda o nome do paciente.
- O vencimento de uma reserva não tem uma pessoa: é gravado com o perfil `system`, na próxima ação que usar o leito ou o paciente, com a hora em que o prazo acabou.
- Uma transferência de leito envolve dois leitos, mas é um fato só. O evento guarda o leito de origem e, em outra coluna, o de destino. O histórico de cada leito procura nas duas.
- Quem define o usuário é o serviço. A tela não envia esse dado.

## Comparação

| Critério | Mesma transação | Fila de eventos | Esperar o login |
|---|---|---|---|
| Mudança sem registro | Não acontece | Pode acontecer, se o evento se perder | Sempre |
| Complexidade | Uma tabela | Fila, consumidor e nova tentativa | Nenhuma agora, retrabalho depois |
| Auditoria fora do ar | Impede internar | Não impede | Não se aplica |

## Consequências

- **Não é segurança.** O usuário é sempre o mesmo, então o registro ainda não identifica uma pessoa. Por isso a API roda só na máquina local e na CI.
- Quem administra o banco ainda pode desligar o gatilho. Ele protege contra erro do código, não contra o dono do banco.
- A justificativa, o detalhe do bloqueio e os motivos da reprovação, da reserva, da transferência e dos cancelamentos são texto livre: alguém pode escrever neles um dado pessoal. A tela precisa avisar.
- Com o login, muda só a origem do usuário.

## Quando rever

- Na fase 2, com o login.
- Se um hospital pedir prazo de guarda ou cópia da auditoria em outro lugar.
