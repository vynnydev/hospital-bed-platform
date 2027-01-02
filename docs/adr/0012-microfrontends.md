# 0012. Web dividida em microfrontends

- **Situação:** aceita em 29/12/2026
- **Vale para:** `microfrontends/shell` e os aplicativos da web
- **Ajustada por:** [0013](0013-independent-components.md), em 31/12/2026: cada aplicativo tem as próprias dependências e a própria cópia do visual
- **Revista em:** 01/01/2027, com o segundo aplicativo

## Contexto

- A web tem uma tela. Dividir agora é barato; com dez telas, seria uma refatoração grande.
- Há públicos diferentes: o gestor usa o computador, e a limpeza usa o celular.
- Uma pessoa desenvolve o projeto. O maior ganho da técnica, várias equipes publicando separado, não existe aqui.

## Decisão

- **Uma casca e poucos aplicativos.** Hoje, a casca, `web-beds` e `web-housekeeping`, a fila de limpeza.
- **Um por público e assunto,** não um por microserviço.
- **Todos falam só com o gateway.** Um aplicativo não importa código de outro: a ligação entre eles é o endereço da página.
- **Uma página para cada endereço, com links comuns.** `/` é `index.html`, e `/limpeza` é `limpeza.html`. Não há código nem biblioteca de rotas: recarregar, voltar e o foco ficam com o navegador.
- **Module Federation no modo `hostProvidesAllShared`,** do plugin oficial para Vite. A casca fornece o React, e o navegador liga as partes por um mapa de importação.
- **Versão exata do plugin,** 1.26.3, a que foi medida.
- **O estilo de cada aplicativo vai dentro do JavaScript dele.** Chegam juntos ou não chegam, então a tela nunca abre sem estilo. Também é um pedido a menos e não exige exceção na política de segurança de conteúdo.
- **Cada aplicativo com o próprio arquivo de versões** e a própria cópia do cabeçalho, do tema e das cores. Até 31/12/2026, eram comuns.
- **Playwright em todos,** e antes da divisão: os mesmos testes passam antes e depois.

![A casca carrega cada aplicativo da web, e todos falam só com o gateway](../diagrams/architecture/microfrontends.png)

### Aplicativos planejados

Lista de 02/01/2027, tirada do [plano de telas](../plans/screens.md). Ela mostra para onde a web vai e não muda a decisão: cada pasta só nasce com a primeira função, e **nome e divisão são confirmados na fase de cada um**.

| Aplicativo | Assunto | Público | Fase |
|---|---|---|---|
| `management` | Painel e movimentos do dia. A previsão entra na fase 3 | Gestão | 2 |
| `admin` | Usuários, permissões, cadastro e configuração das unidades | Administração | 2 |
| `network` | Cidade e pedidos de vaga entre hospitais | Gestão de leitos e regulação | 2b |
| `finance` | Contas, glosas e custos | Financeiro | 5 |
| `queues` | Filas do SUS, lado da equipe | Equipe de regulação | 5 |
| `clinic` | Consultório, exames, farmácia e recepção | Equipe da clínica | 5 |
| `patient` | Exames liberados, telemedicina e lugar na fila | Paciente e cidadão | 5 |

- **`beds` continua crescendo:** reserva, transferência e histórico, ainda na fase 1.
- **Na casca, e não em um aplicativo:** login e perfil, na fase 2, e a AIDA, na fase 3. Aparecem em todas as páginas.
- **Paciente e cidadão ficam separados da equipe:** são os únicos de fora do hospital.
- **Fora da lista:** os estudos de IA e a [central da plataforma](../plans/platform-operations.md), de quem desenvolve. O lugar deles ainda não foi decidido.

## O que medimos

| | Primeiro carregamento | Aumento |
|---|---:|---:|
| Web em um aplicativo só | 117,2 KB | |
| Module Federation, modo padrão | 193,1 KB | +65% |
| Modo padrão, com o motor dividido | 174,4 KB | +49% |
| Modo escolhido, na prova | 126,6 KB | +8% |
| **Modo escolhido, como entrou** | **125,8 KB** | **+7%** |

Limite definido antes de medir: 20%. Navegador com cache vazio e arquivos comprimidos.

Em 01/01/2027, contra a mesma base de 117,2 KB:

| | Primeiro carregamento | Aumento |
|---|---:|---:|
| Mapa, já com a internação, antes do segundo aplicativo | 128,6 KB | +10% |
| **Mapa, em `/`, com o segundo aplicativo** | **129,2 KB** | **+10%** |
| **Limpeza, em `/limpeza`** | **124,9 KB** | **+7%** |

Em 02/01/2027, com liberar, reprovar, bloquear e desbloquear no cartão do leito, o mapa passou a 134,4 KB, ou +15%. A limpeza não mudou.

Cada endereço baixa só o seu aplicativo. O segundo entrou sem remendo no plugin. O tempo até a tela aparecer não foi medido de novo.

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
| Os dois aplicativos na mesma página, com troca por código | Pede código de rotas e deixa dois estilos na página, um podendo mudar o outro |
| iframe | Pior para celular, teclado e endereço |

## Consequências

- **Ganho:** se o `web-beds` não carregar, a casca abre e avisa. Ele também pode ser publicado sozinho, sem refazer a casca.
- **Custo:** mudar de página carrega a página de novo, com os arquivos já no cache. O andar escolhido no mapa se perde.
- **Custo:** mais builds, mais peças e um recurso experimental. O primeiro carregamento cresceu 7% na divisão.
- **Cache:** mudar só uma cor do mapa faz o navegador baixar de novo o arquivo inteiro do `web-beds`, de cerca de 8 KB.
- **Ordem de construção:** nenhuma. A casca conhece o `web-beds` por um contrato, e não pelos arquivos dele.
- **Desenvolvimento:** no `web-beds` sozinho, a mudança aparece na hora. Dentro da casca, é preciso recarregar a página.
- **Atualizar o React** precisa acontecer em todos ao mesmo tempo, porque a casca fornece uma versão só.
- **O arquivo de entrada de cada aplicativo** não pode ficar em cache longo. Os arquivos da versão anterior ficam guardados por um tempo, para quem está com a página aberta.
- **A política de segurança de conteúdo** precisa autorizar o mapa de importação.

## Como conferimos

- Os 11 testes do Playwright de antes da divisão passaram sem nenhuma linha alterada, e a foto da tela é idêntica.
- Um teste tira do ar cada arquivo de cada aplicativo, um por vez, e exige o aviso. Com um fora do ar, o outro continua abrindo. Se o estilo voltar a ser um arquivo à parte, ele falha.
- Outro teste confere que cada página pede o seu aplicativo antes de a casca rodar, e que não pede o outro.
- Os testes também abrem, recarregam e voltam entre `/` e `/limpeza`. Um endereço desconhecido responde 404.

## O que ainda não foi testado

Celular real, Firefox e Safari. Dois aplicativos na mesma página também não: nenhum endereço faz isso.

## Quando rever

Trocar pelo plano B se o plugin remover o modo, se a espera incomodar no celular, ou se um aplicativo novo exigir remendos.
