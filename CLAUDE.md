# hospital-bed-platform

Gestão de leitos hospitalares. O repositório é **público**: nada de segredo, dado pessoal ou nome de hospital real.

## Antes de mudar algo

- Regras do leito: `docs/domain/bed-states.md`. Termos: `docs/domain/glossary.md`.
- Planejamento, decisões e evidências: `docs/plans/product-plan.md`. Casos de uso: `docs/domain/use-cases.md`.
- Plano e ordem das branches: `docs/plans/phase-1-beds.md`.
- Como rodar e testar: `docs/runbooks/run-locally.md`.

## Código

- `gateway`: TypeScript e GraphQL, única porta de entrada da web. Junta e traduz dados: sem regra de negócio, sem banco. Fala REST com os serviços. Condições em `docs/adr/0002-graphql-gateway.md`.
- `microservices/bed-service`: leitos, internações, transferências, limpeza e histórico, que mudam na mesma transação. Módulos em `src/bed_service/modules/<módulo>/{domain,application,infrastructure,presentation}`. Dependências apontam para dentro; `tests/architecture` confere.
- Serviço novo só com funcionalidade real e dados próprios. Motivos em `docs/adr/0001-gateway-and-services.md`.
- `microfrontends/*`: regras e acesso à API fora dos componentes. Nenhum componente usa arquivo de outra pasta (`docs/adr/0013-independent-components.md`). Cabeçalho, tema, cores e nome do produto são cópias iguais em `src/design` de cada aplicativo; `scripts/check-design.sh` confere.
- Interface só na fronteira externa ou com mais de uma implementação. Camada que só repassa dados é removida.
- Código, arquivos e commits em inglês. Tela e documentação em português.
- `README.md` (inglês) e `README.pt-BR.md` mudam juntos.
- Dependência nova precisa de motivo na tabela de `docs/runbooks/run-locally.md`.

## Limites

- Pacientes 100% sintéticos. Dado público real só por hospital, sem pacientes, e apenas para testar a previsão. Nada de sugerir remédio, diagnóstico ou conduta, exceto nos estudos de `docs/plans/clinical-ai.md` (opções para o médico) e `docs/plans/nursing-care.md` (cuidados para o enfermeiro): de um protocolo, com fonte, sem dose, em serviço separado, só com pacientes fictícios. IA nunca prioriza pacientes. Custo e forma de pagamento nunca decidem cuidado.
- Número fixo ou aleatório na tela só com o aviso "simulado".
- Estado nunca só pela cor. Tudo funciona pelo teclado.
- Nenhum recurso pago na nuvem sem confirmação e estimativa de custo.

## Trabalho

- Um comando pesado por vez: a máquina tem pouca memória. Encerrar os servidores abertos.
- Fluxo e verificações: `docs/plans/delivery-pipeline.md`. Job novo da CI entra no `needs` de `ci-passed`. Ação do GitHub fixada pelo commit.
- Uma branch por funcionalidade. Commit, push e PR só a pedido, sem linhas de coautoria ou de ferramenta.
