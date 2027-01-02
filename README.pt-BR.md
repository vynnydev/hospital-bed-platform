# Hospital Bed Platform

[English](README.md) | **Português**

![React 19](https://img.shields.io/badge/React-19-20232A?logo=react&logoColor=white)
![Module Federation](https://img.shields.io/badge/Module_Federation-microfrontends-5B21B6)
![TypeScript 6](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)
![Vite 8](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)
![Tailwind CSS 4](https://img.shields.io/badge/Tailwind_CSS-4-0F172A?logo=tailwindcss&logoColor=white)
![Node.js 24](https://img.shields.io/badge/Node.js-24-2B5F2B?logo=nodedotjs&logoColor=white)
![GraphQL Yoga 6](https://img.shields.io/badge/GraphQL-Yoga_6-B0107F?logo=graphql&logoColor=white)
![OpenAPI](https://img.shields.io/badge/OpenAPI-Swagger_%7C_ReDoc-3F6212?logo=openapiinitiative&logoColor=white)
![Python 3.14](https://img.shields.io/badge/Python-3.14-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-REST-00796B?logo=fastapi&logoColor=white)
![SQLAlchemy 2](https://img.shields.io/badge/SQLAlchemy-2-9A1B1E?logo=sqlalchemy&logoColor=white)
![Alembic](https://img.shields.io/badge/Alembic-migrations-6B4F1D)
![Pydantic 2](https://img.shields.io/badge/Pydantic-2-B0154F?logo=pydantic&logoColor=white)
![PostgreSQL 18](https://img.shields.io/badge/PostgreSQL-18-336791?logo=postgresql&logoColor=white)
![Playwright](https://img.shields.io/badge/Playwright-E2E-1E7A34)
![Vitest 5](https://img.shields.io/badge/Vitest-5-4D6B12?logo=vitest&logoColor=white)
![Testing Library](https://img.shields.io/badge/Testing_Library-React-B32D2A?logo=testinglibrary&logoColor=white)
![pytest](https://img.shields.io/badge/pytest-Python-0A6E9E?logo=pytest&logoColor=white)
![Ruff](https://img.shields.io/badge/Ruff-lint-5B3A8E?logo=ruff&logoColor=white)
![mypy](https://img.shields.io/badge/mypy-strict-1F5082)
![ESLint 10](https://img.shields.io/badge/ESLint-10-4B32C3?logo=eslint&logoColor=white)
![Docker Compose](https://img.shields.io/badge/Docker-Compose-1D63ED?logo=docker&logoColor=white)
![uv](https://img.shields.io/badge/uv-Python_packages-7A1FA2?logo=uv&logoColor=white)
![Terraform](https://img.shields.io/badge/Terraform-IaC-6D3FC0?logo=terraform&logoColor=white)
![GitHub Actions](https://img.shields.io/badge/GitHub_Actions-CI-24292F?logo=githubactions&logoColor=white)
![CodeQL](https://img.shields.io/badge/CodeQL-security-24292F?logo=github&logoColor=white)
![SonarQube Cloud](https://img.shields.io/badge/SonarQube_Cloud-code_quality-0F5E9C?logo=sonarqubecloud&logoColor=white)
![Dependabot](https://img.shields.io/badge/Dependabot-updates-0B5CAD?logo=dependabot&logoColor=white)

[![CI](https://github.com/vynnydev/hospital-bed-platform/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/vynnydev/hospital-bed-platform/actions/workflows/ci.yml)
[![Última versão](https://img.shields.io/github/v/release/vynnydev/hospital-bed-platform?label=vers%C3%A3o)](https://github.com/vynnydev/hospital-bed-platform/releases)
[![Licença: MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-blue)](LICENSE)

## Índice

- [Visão geral](#visão-geral)
- [Telas](#telas)
- [Ciclo do leito](#ciclo-do-leito)
- [Arquitetura](#arquitetura)
- [Como rodar](#como-rodar)
- [Testes](#testes)
- [Estrutura do projeto](#estrutura-do-projeto)
- [Próximas fases](#próximas-fases)
- [Limites](#limites)
- [Licença](#licença)

## Visão geral

Gestão de leitos hospitalares: quais leitos estão livres, quais estão parados e quem precisa agir agora.

Um leito não fica livre quando o paciente sai. Ainda falta limpar, conferir e liberar, e cada etapa é de uma equipe diferente. Este projeto acompanha o leito nesse ciclo inteiro e mostra onde o tempo se perde.

![Protótipo de hospitais: prédio isométrico com um andar aberto, cada bloco é um leito](docs/images/hospitals.png)

> **Situação: em desenvolvimento.** A base já funciona: serviços, gateway, web e CI. O mapa de leitos já mostra os dados do banco. Pelo mapa, já dá para internar um paciente fictício em um leito livre, conferir e liberar um leito limpo e bloquear um leito vazio. A página da limpeza inicia e conclui a limpeza dos leitos. Os serviços também já reservam leitos, registram a alta e a saída e fazem a troca de leito no mesmo hospital. As telas para isso são o próximo passo.

## Telas

São protótipos com dados simulados, feitos para aprovar cada tela antes de escrever o código do produto. A tela que já funciona está em [Como rodar](#como-rodar).

### Mapa de leitos

Quartos dos dois lados do corredor, como no andar de verdade. Os leitos ocupados ficam discretos, e os que pedem ação se destacam. Ao escolher um leito, um cartão mostra as ações do estado dele: internar, bloquear, registrar a alta e a saída ou liberar depois da limpeza. Cada ação pede confirmação.

![Protótipo do mapa: quartos ao longo de um corredor, cada leito com o seu estado](docs/images/bed-map.png)

O modo escuro é o padrão, e um clique muda para o claro. A escolha fica guardada no navegador.

![O mesmo mapa de leitos no modo claro](docs/images/bed-map-light.png)

### Mapa compacto

O hospital inteiro em uma tela, com o tempo de cada leito no estado atual.

![Todos os leitos do hospital juntos, por andar e área](docs/images/bed-map-compact.png)

**Voltar no tempo** mostra como estavam os leitos em outro dia e horário. É só para consulta: nada pode ser mudado no passado.

![O mapa compacto em um momento do passado, com a escolha de dia e horário](docs/images/bed-map-past.png)

### Andar e quarto em 3D

Um botão alterna entre a planta e o 3D. A planta é a leitura mais rápida, e o 3D ajuda a se localizar. Os dois mostram os mesmos leitos.

![O andar em 3D, visto de frente: setores, corredores e camas com o estado de cada leito](docs/images/ward-3d.png)

O número do quarto abre o quarto por dentro, com os objetos cadastrados nele. O cadastro é simulado.

![Quarto por dentro em 3D, ao lado da lista de objetos](docs/images/room-3d.png)

### Ficha do leito

O estado atual, as ações de cada perfil e o histórico de quem fez o quê.

![Protótipo da ficha: ciclo de estados, ações e histórico](docs/images/bed-details.png)

### Internar paciente

Os pedidos aparecem por ordem de espera, com alertas de sexo do quarto e de especialidade. Seguir com alerta exige justificativa, e a decisão é sempre de uma pessoa.

![Janela de internação sobre o mapa: pedidos em ordem de espera, alguns com alerta](docs/images/admission.png)

### Limpeza

Feita para o celular, com botões grandes. A espera conta desde a saída do paciente. Uma limpeza reprovada mostra o motivo e não vai para o fim da fila.

![Fila de limpeza: leitos em limpeza à esquerda e leitos esperando à direita](docs/images/cleaning.png)

### Transferências

A enfermagem pede, e o gestor de leitos escolhe o destino, inicia e conclui. O leito de destino fica reservado até a troca.

![Transferências em três colunas: esperam aprovação, aprovadas e a caminho](docs/images/transfers.png)

### Movimentos do dia

As entradas, saídas e transferências previstas para hoje, por área. A tela só mostra o que já está pedido ou marcado: não prevê como o dia vai terminar.

![Tabela por área e três listas: entradas, saídas e transferências](docs/images/movements.png)

### Histórico do leito

O que mudou, quando, por quê e quem fez, com filtros por leito, tipo de mudança e pessoa. Não mostra o nome do paciente.

![Histórico em cartões por dia, com o motivo e a pessoa de cada mudança](docs/images/history.png)

### Painel

Seis números mostram como está o hospital, como a ocupação e os leitos livres. Abaixo deles, a etapa que mais passa da meta aparece primeiro, da alta ao leito livre.

![Protótipo do painel: seis números por área e o tempo em cada etapa](docs/images/dashboard.png)

### Entrada e instruções

O login é simulado: escolha uma conta de demonstração e use qualquer senha. No primeiro uso, um instrutor apresenta a tela.

![Login com o banner à esquerda e o formulário à direita](docs/images/login.png)

### Filas do SUS

Só hospital público tem essas filas, mesmo quando a gestão é privada. Quando alguém não pode ir, a vaga é oferecida à próxima pessoa, e a tela explica o motivo. O cidadão acompanha a posição dele. Problemas e fontes estão em [public-health.md](docs/plans/public-health.md).

![Fila em 3D, vagas da semana e ordem explicada](docs/images/queue.png)

### Telemedicina

O paciente autoriza antes de entrar e pode pedir consulta presencial a qualquer momento. A médica escreve e assina o registro. A chamada é simulada, e a imagem da câmera não sai do computador. As regras e fontes estão em [telemedicine.md](docs/plans/telemedicine.md).

![Sala de vídeo com a médica, medidas, calendário e próximas consultas](docs/images/telemedicine.png)

### Cidade e AIDA

A cidade mostra os hospitais e as clínicas da rede, com busca e configuração de setores. A viagem leva a câmera de um setor a outro.

![Cidade em 3D, com as unidades coloridas pela situação](docs/images/city.png)

![Viagem pelos setores, parada na UTI](docs/images/trip.png)

A AIDA abre pela esfera no canto da tela. No protótipo ela responde por regras, sem IA ligada. Todas as telas planejadas estão em [screens.md](docs/plans/screens.md).

![Janela da AIDA, com sugestões e campo de texto](docs/images/aida.png)

### Clínica

Uma visão do futuro: cada sala abre um módulo, como exames, receita, WhatsApp e financeiro. Tudo é simulado, e o médico assina o que é de saúde. A ordem está em [clinic-vision.md](docs/plans/clinic-vision.md), e as regras do dinheiro em [finance.md](docs/plans/finance.md): custo e forma de pagamento nunca decidem cuidado.

![Clínica em 3D, com uma sala para cada módulo](docs/images/clinic-3d.png)

## Ciclo do leito

`livre` → `reservado` → `ocupado` → `aguardando limpeza` → `em limpeza` → `aguardando liberação` → `livre`

![Diagrama BPMN: do pedido de leito ao leito livre de novo](docs/diagrams/bpmn/bed-cycle.png)

- A reserva é opcional, e um leito também pode ficar `bloqueado`, por exemplo para manutenção.
- Outros fluxos: [problemas](docs/diagrams/bpmn/bed-cycle-problems.png) e [transferência](docs/diagrams/bpmn/bed-transfer.png).
- Fluxos planejados: [alta com pendências](docs/diagrams/bpmn/planned-discharge.png), [vaga entre hospitais](docs/diagrams/bpmn/inter-hospital-request.png), [vaga da fila do SUS](docs/diagrams/bpmn/sus-queue-offer.png) e [estudo de IA clínica](docs/diagrams/bpmn/clinical-ai-review.png).
- Todas as regras estão em [bed-states.md](docs/domain/bed-states.md).

**Meta principal da fase 1:** 50 pedidos simultâneos pelo mesmo leito devem resultar em exatamente uma internação, com prova por teste. O teste já passa, com o PostgreSQL de verdade: [como funciona](docs/adr/0005-one-occupancy-guaranteed-by-the-database.md).

## Arquitetura

O que funciona hoje:

![Arquitetura de hoje: a web fala GraphQL com o gateway, que fala REST com o serviço de leitos, que usa o PostgreSQL](docs/diagrams/architecture/current-services.png)

- **O padrão se chama [API Gateway](https://microservices.io/patterns/apigateway), na forma [Backend for Frontend (BFF)](https://learn.microsoft.com/en-us/azure/architecture/patterns/backends-for-frontends).** A web fala com uma só API de borda, feita para ela, e essa API fala com os microserviços.
- **A web só conhece o gateway.** O gateway junta e traduz dados. Não tem banco nem regra de negócio.
- **Leitos, internações, transferências e limpeza ficam em um só serviço**, porque mudam na mesma transação. É isso que impede dois pacientes no mesmo leito.
- **Um serviço novo só nasce com uma funcionalidade real e dados próprios.**

O que está planejado (linha cheia já existe, linha tracejada é futuro):

![Diagrama de arquitetura: todos os serviços planejados, por fase](docs/diagrams/architecture/services.png)

A web também é dividida: a casca abre a página e carrega cada aplicativo, publicado em separado ([desenho](docs/diagrams/architecture/microfrontends.png)).

Motivos e trade-offs: [separação dos serviços](docs/adr/0001-gateway-and-services.md), [gateway em GraphQL](docs/adr/0002-graphql-gateway.md), [microfrontends](docs/adr/0012-microfrontends.md) e [hospedagem da web](docs/adr/0011-web-hosting.md). Todos os desenhos estão no [índice de diagramas](docs/diagrams/README.md).

## Como rodar

Você precisa de Docker, [uv](https://docs.astral.sh/uv/) e Node.js 24.

```bash
git clone https://github.com/vynnydev/hospital-bed-platform.git
cd hospital-bed-platform
nvm use
./scripts/dev.sh
```

O script cria o `.env` a partir do exemplo, instala o que falta e liga tudo. `Ctrl+C` desliga tudo e mantém os dados.

| Parte | Endereço |
|---|---|
| Web | <http://localhost:5173> |
| API Gateway (GraphQL), única entrada da web | [GraphiQL](http://127.0.0.1:8000/api/graphql) |
| API do serviço de leitos | [Swagger](http://127.0.0.1:8001/docs) ou [ReDoc](http://127.0.0.1:8001/redoc) |

Para ler as APIs sem ligar nada: [`openapi.json`](microservices/bed-service/openapi.json) (REST) e [`schema.graphql`](gateway/schema.graphql) (GraphQL). Os dois saem do código, e os testes falham se ficarem desatualizados: [como atualizar](docs/runbooks/run-locally.md#contratos).

A web abre no mapa de leitos, montado a partir do cadastro. Para internar um paciente fictício, escolha um leito livre e depois **Internar paciente**. Quem já está nos leitos foi internado pelas mesmas regras do serviço.

O cartão do leito também libera ou reprova a limpeza, bloqueia e desbloqueia, sempre com confirmação. O mapa lê os dados de novo a cada 30 segundos. A imagem usa os dados dos testes:

![A web real de hoje: o mapa do 2º andar do hospital fictício e o cartão de um leito à espera da liberação](docs/images/bed-map-app.png)

A internação de verdade, com os alertas e a justificativa:

![Janela Internar paciente na web real: dois alertas e o campo de justificativa](docs/images/admission-app.png)

O menu leva à fila de limpeza, em <http://localhost:5173/limpeza>. A imagem usa os dados dos testes:

![Fila de limpeza na web real: um leito em limpeza e outro na fila, com o motivo da reprovação](docs/images/cleaning-app.png)

Para abrir os protótipos, rode o comando abaixo e acesse <http://localhost:5500/bed-map.html>.

```bash
python3 -m http.server 5500 --bind 127.0.0.1 --directory docs/prototypes
```

## Testes

```bash
uv run --directory microservices/bed-service pytest -m "not integration"
npm --prefix gateway test
npm --prefix microfrontends/shell test
npm --prefix microfrontends/beds test
npm --prefix microfrontends/housekeeping test
npm --prefix e2e test
```

O último abre a web em um navegador de verdade, que precisa ser [baixado uma vez](docs/runbooks/run-locally.md#testes-no-navegador). O teste de integração precisa do banco ligado. Todas as verificações e os problemas comuns estão no [guia de uso](docs/runbooks/run-locally.md).

### Produto inteiro, no GitHub

A cada PR, o GitHub Actions liga um computador temporário com a web, o gateway, o serviço de leitos e um PostgreSQL de verdade. O teste de ponta a ponta (E2E) interna um paciente fictício no navegador, recarrega a página e confere se o leito continua ocupado. Depois, inicia e conclui uma limpeza. No fim, tudo é apagado.

![Do envio do código ao resultado: o computador temporário, os programas, o banco e os cinco passos do teste](docs/diagrams/architecture/ci-whole-product.png)

Todo PR passa pelas mesmas verificações: testes, conversa entre os apps, links da documentação, Terraform, segurança dos workflows e dependências novas. Detalhes: [esteira de entrega](docs/plans/delivery-pipeline.md).

## Estrutura do projeto

| Pasta | Conteúdo |
|---|---|
| `gateway` | GraphQL, única porta de entrada da web |
| `microservices/bed-service` | Leitos, internações, bloqueios e limpeza |
| `microfrontends/shell` | Casca da web: abre a página e cada aplicativo |
| `microfrontends/beds` | Mapa de leitos, [publicado em separado](docs/adr/0012-microfrontends.md) |
| `microfrontends/housekeeping` | Fila de limpeza, também publicada em separado |
| `e2e` | Testes do produto inteiro em um navegador de verdade, a única pasta que conhece várias partes |
| `docs` | Planos, regras, decisões, diagramas e protótipos |
| `infra` | PostgreSQL local, as imagens rodando juntas e o [Terraform](infra/terraform/README.md) para a AWS, ainda não aplicado |
| `scripts` | `dev.sh`, que liga tudo |

Cada componente instala, testa e constrói sozinho, sem arquivo de outra pasta. A CI prova isso em uma cópia fora do repositório: [componentes independentes](docs/adr/0013-independent-components.md).

## Próximas fases

Decisões e evidências: [planejamento](docs/plans/product-plan.md). Tudo o que cada pessoa pode fazer: [casos de uso](docs/domain/use-cases.md).

- [x] Regras do leito, diagramas e protótipos
- [x] Base: gateway, serviço de leitos, web e CI
- [ ] **Fase 1, leitos.** Marcado: já funciona pela tela
  - [x] Mapa de leitos, montado a partir do cadastro
  - [x] Internação
  - [x] Limpeza: iniciar e concluir
  - [x] Liberar e reprovar a limpeza, bloquear e desbloquear o leito
  - [x] Alta e saída
  - [ ] Reserva: funciona nos serviços, falta a tela
  - [ ] Transferência no mesmo hospital: funciona nos serviços, falta a tela
  - [ ] Histórico: já é gravado, faltam a consulta e a tela
- [ ] **Fase 2, operação:** login, tela de cadastro de andares e leitos, alertas, atualização ao vivo e indicadores
- [ ] **Fase 2b, rede de unidades:** cadastro de hospitais pelos dados abertos e pedido de vaga entre unidades
- [ ] **Fase 3, IA de gestão:** assistente só de leitura e previsão de ocupação, mantida apenas se errar menos que uma média simples
- [ ] **Fase 4, nuvem:** AWS com Terraform, testado antes na máquina local. As imagens e o controle de gasto já estão prontos
- [ ] **Fase 5, depois:** financeiro primeiro, em seguida mapa 3D com dados reais, filas do SUS e módulos da clínica

## Limites

- Todos os dados são sintéticos. Nenhum paciente, profissional ou hospital real.
- Hoje não sugere remédio, diagnóstico ou tratamento. Um [estudo separado](docs/plans/clinical-ai.md), só com pacientes fictícios e decisão do médico, está planejado.
- As regras do leito são escolhas do projeto. Um profissional do hospital precisa revisar antes de uso real.
- Só para uso local. Ainda não há login, então não exponha na internet.

## Licença

[MIT](LICENSE). As fontes mantêm a licença própria, a SIL Open Font License.
