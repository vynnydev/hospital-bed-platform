# 0008. Mapa 2D montado a partir do cadastro

- **Situação:** aceita em 28/12/2026
- **Relacionada:** [0002](0002-graphql-gateway.md)

## Contexto

O mapa é a primeira tela com dados do banco. Cada hospital tem andares, áreas e quartos diferentes, e isso muda com o tempo. Os protótipos mostraram duas formas de ver o andar: a planta em 2D e o 3D.

## Decisão

A tela desenha a planta em 2D a partir do cadastro. Cada quarto tem um lado do corredor e uma posição, e cada leito tem uma posição no quarto. Não há desenho guardado nem medida real.

O 3D continua como experimento, no protótipo.

## Comparação

| Critério | 2D pelo cadastro | Planta desenhada para cada hospital | 3D |
|---|---|---|---|
| Leito novo | Aparece sozinho | Alguém precisa mudar o desenho | Aparece, se for montado do cadastro |
| Parecido com o andar real | Só a ordem e os lados do corredor | Muito | Só a ordem |
| Leitura rápida dos estados | Boa: todos os leitos visíveis, com texto | Depende do desenho | Pior: um leito pode esconder outro |
| Teclado e leitor de tela | Botões comuns da página | Exige trabalho extra | Exige uma segunda versão da tela |
| Celular | Os quartos passam para a linha de baixo | Exige aproximar e arrastar | Pesado para aparelhos simples |

## Consequências

- Um leito, uma área ou um andar novo aparece ao recarregar a página, sem mudar código.
- Um andar com dois corredores ou em forma de L vira uma linha reta por área.
- A contagem segue as [regras do leito](../domain/bed-states.md): o leito extra só conta enquanto está ocupado.
- A regra da contagem fica na web, em uma função testada, porque só o mapa a usa.

## Quando rever

- Se um hospital precisar da planta real para se localizar.
- Se outra tela precisar da mesma contagem: aí ela vai para o serviço de leitos.
