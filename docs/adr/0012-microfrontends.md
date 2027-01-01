# 0012. Web dividida em microfrontends

- **Situação:** aceita em 29/12/2026
- **Vale para:** `microfrontends/shell` e os próximos aplicativos da web
- **Ajustada por:** [0013](0013-independent-components.md), em 31/12/2026: cada aplicativo tem as próprias dependências e a própria cópia do visual

## Contexto

- A web tem uma tela. Dividir agora é barato; com dez telas, seria uma refatoração grande.
- Há públicos diferentes: o gestor usa o computador, e a limpeza usa o celular.
- Uma pessoa desenvolve o projeto. O maior ganho da técnica, várias equipes publicando separado, não existe aqui.

## Decisão

- **Uma casca e poucos aplicativos.** Começa com a casca e `web-beds`. `web-housekeeping` nasce com a função de limpeza.
- **Um por público e assunto,** não um por microserviço.
- **Todos falam só com o gateway.** Um aplicativo não importa código de outro: a ligação entre eles é o endereço da página.
- **Module Federation no modo `hostProvidesAllShared`,** do plugin oficial para Vite. A casca fornece o React, e o navegador liga as partes por um mapa de importação.
- **Versão exata do plugin,** 1.26.3, a que foi medida.
- **O estilo de cada aplicativo vai dentro do JavaScript dele.** Chegam juntos ou não chegam, então a tela nunca abre sem estilo. Também é um pedido a menos e não exige exceção na política de segurança de conteúdo.
- **Cada aplicativo com o próprio arquivo de versões** e a própria cópia do cabeçalho, do tema e das cores. Até 31/12/2026, eram comuns.
- **Playwright em todos,** e antes da divisão: os mesmos testes passam antes e depois.

![A casca carrega cada aplicativo da web, e todos falam só com o gateway](../diagrams/architecture/microfrontends.png)

## O que medimos

| | Primeiro carregamento | Aumento |
|---|---:|---:|
| Web em um aplicativo só | 117,2 KB | |
| Module Federation, modo padrão | 193,1 KB | +65% |
| Modo padrão, com o motor dividido | 174,4 KB | +49% |
| Modo escolhido, na prova | 126,6 KB | +8% |
| **Modo escolhido, como entrou** | **125,8 KB** | **+7%** |

Limite definido antes de medir: 20%. Navegador com cache vazio e arquivos comprimidos.

Tempo até o mapa aparecer, em um 4G lento simulado. Mediana de 15 aberturas intercaladas, na mesma máquina:

| | Tempo |
|---|---:|
| Web em um aplicativo só | 1,54 s |
| Separada, sem os dois cuidados | cerca de 2,05 s |
| **Separada, como entrou** | **1,58 s** |

Os dois cuidados:

- **A página da casca já pede o `web-beds`,** em vez de esperar a casca rodar.
- **Sem um "carregando" vazio.** O React segura por 300 ms a troca de um aviso de espera pela tela pronta.

Um sem o outro não resolve: o tempo volta para perto de 2 s.

## Alternativas

| Opção | Por que não |
|---|---|
| Um aplicativo só | Mais simples, mas a divisão ficaria mais cara a cada tela |
| Pacotes juntados no build | Publicar um obriga a publicar todos. É o **plano B**, com as mesmas pastas |
| Modo padrão do Module Federation | Passou do limite de tamanho |
| iframe | Pior para celular, teclado e endereço |

## Consequências

- **Ganho:** se o `web-beds` não carregar, a casca abre e avisa. Ele também pode ser publicado sozinho, sem refazer a casca.
- **Custo:** mais builds, mais peças e um recurso experimental. O primeiro carregamento cresce 7%.
- **Cache:** mudar só uma cor do mapa faz o navegador baixar de novo o arquivo inteiro do `web-beds`, de cerca de 8 KB.
- **Ordem de construção:** nenhuma. A casca conhece o `web-beds` por um contrato, e não pelos arquivos dele.
- **Desenvolvimento:** no `web-beds` sozinho, a mudança aparece na hora. Dentro da casca, é preciso recarregar a página.
- **Atualizar o React** precisa acontecer em todos ao mesmo tempo, porque a casca fornece uma versão só.
- **O arquivo de entrada de cada aplicativo** não pode ficar em cache longo. Os arquivos da versão anterior ficam guardados por um tempo, para quem está com a página aberta.
- **A política de segurança de conteúdo** precisa autorizar o mapa de importação.

## Como conferimos

- Os 11 testes do Playwright de antes da divisão passaram sem nenhuma linha alterada, e a foto da tela é idêntica.
- Um teste tira do ar cada arquivo do `web-beds`, um por vez, e exige o aviso. Se o estilo voltar a ser um arquivo à parte, ele falha.
- Outro teste confere que a página pede o `web-beds` antes de a casca rodar.

## O que ainda não foi testado

Celular real, Firefox, Safari, dois aplicativos ao mesmo tempo e a navegação entre endereços. A ligação pelo endereço da página é uma decisão, ainda sem prova.

## Quando rever

Trocar pelo plano B se o plugin remover o modo, se a espera incomodar no celular, ou se a segunda parte exigir novos remendos.
