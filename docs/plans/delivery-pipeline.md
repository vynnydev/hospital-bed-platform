# Esteira de entrega

> Situação: a parte 1 está no código. A parte 2 espera uma conta da AWS e não cria nenhum recurso.
> Decisão e comparação: [ADR 0003](../adr/0003-delivery-pipeline.md).

## Índice

1. [O que funciona agora](#1-o-que-funciona-agora)
2. [Do trabalho ao merge](#2-do-trabalho-ao-merge)
3. [Configuração do repositório](#3-configuração-do-repositório)
4. [Plano para a AWS](#4-plano-para-a-aws)
5. [Mudanças com IA](#5-mudanças-com-ia)
6. [Como medir](#6-como-medir)
7. [Versões](#7-versões)
8. [O que não fazer agora](#8-o-que-não-fazer-agora)

## 1. O que funciona agora

| Verificação | O que barra |
|---|---|
| `bed-service`, `gateway`, `web` (casca, mapa e limpeza) | Formato, tipos, testes ou build com erro. Nos dois primeiros, também contrato de API desatualizado ou sem descrição. Cada componente é copiado para fora do repositório antes, então também barra o que depende de [outra pasta](../adr/0013-independent-components.md) |
| `web-e2e` | Web pronta que não funciona no navegador: estilo, teclado, celular, consulta fora do esquema do gateway ou aplicativo que falha sem aviso |
| `smoke` | Web, gateway, serviço de leitos e banco que não conversam. Interna um paciente fictício no navegador, recarrega a página e confere se ficou gravado, sem nada simulado |
| `images` | Imagem que não constrói, roda como root, não migra o banco ou não para quando pedido |
| `terraform` | Formato, sintaxe ou regra de gasto e desligamento com erro. O provedor é simulado: não há conta nem credencial |
| `repository` | Link quebrado na documentação, visual diferente entre os aplicativos da web e erro ou falha de segurança nos workflows |
| `dependencies` | Dependência nova com falha conhecida, alta ou crítica |
| `ci-passed` | Qualquer uma das anteriores com falha. É a verificação obrigatória |
| `pr-title` | Título fora do padrão `tipo(escopo): resumo` |

O job `smoke` é o teste de ponta a ponta (E2E) do produto inteiro:

![Do envio do código ao resultado: computador temporário, programas, banco e os cinco passos do teste](../diagrams/architecture/ci-whole-product.png)

- **Dependabot:** um PR por mês para cada serviço, um para toda a web e um para o Terraform. Versões novas esperam 7 dias. Versão grande de Node, Python, PostgreSQL e TypeScript não chega sozinha: o motivo está em `.github/dependabot.yml`.
- **Ações do GitHub:** fixadas pelo código do commit, como [recomenda o GitHub](https://docs.github.com/en/actions/reference/security/secure-use), porque uma tag pode mudar de lugar.
- **Permissão:** a esteira só lê o repositório. Não há segredo nela.
- **Custo:** zero. Os executores padrão são [gratuitos em repositório público](https://docs.github.com/en/billing/concepts/product-billing/github-actions).

## 2. Do trabalho ao merge

1. Criar a branch a partir da `main` atualizada: `feat/`, `fix/`, `docs/`, `ci/` ou `chore/`.
2. Fazer uma funcionalidade só. O alvo é terminar em poucos dias.
3. Abrir o PR com o modelo preenchido.
4. Esperar `ci-passed` e `pr-title`.
5. Juntar com commit de merge. A branch fica guardada.

Se a `main` quebrar, a primeira ação é reverter o PR. A correção vem depois, em outra branch.

## 3. Configuração do repositório

Parte da proteção fica no GitHub, fora do código. Cada comando roda uma vez.

Antes do PR da esteira, ligar o grafo de dependências e os alertas. Sem isso, `dependencies` falha:

```bash
gh api -X PUT repos/vynnydev/hospital-bed-platform/vulnerability-alerts
```

Ligar a análise de segurança do código, o CodeQL:

```bash
gh api -X PATCH repos/vynnydev/hospital-bed-platform/code-scanning/default-setup -f state=configured
```

Depois do merge da esteira, proteger a `main`:

```bash
gh api -X POST repos/vynnydev/hospital-bed-platform/rulesets --input .github/rulesets/main.json
```

A regra impede push direto, push forçado e exclusão da `main`. Não há exceção, nem para o dono. Em uma emergência, ela pode ser desligada nas configurações do repositório.

O bloqueio de segredos no push já estava ligado em 27 de dezembro de 2026.

## 4. Plano para a AWS

A base é a [arquitetura de referência de esteiras da AWS](https://pipelines.devops.aws.dev/application-pipeline/). O pacote é criado uma vez e segue igual por todos os ambientes.

| Etapa | O que faz | Avança quando |
|---|---|---|
| 1. Verificar | Tudo da seção 1 | `ci-passed` |
| 2. Empacotar | Cria as imagens, com lista de componentes e [atestado de origem](https://docs.github.com/en/actions/concepts/security/artifact-attestations) | Sem falha alta ou crítica na imagem |
| 3. Planejar | `terraform plan`, regras de segurança e custo estimado | Plano lido e custo aprovado |
| 4. Teste | Publica, migra o banco e testa entre os apps | Testes de ponta a ponta |
| 5. Pré-produção | Ambiente parecido com o real, com teste de carga e de segurança | Metas de tempo e de erro cumpridas |
| 6. Produção | Aprovação de uma pessoa e publicação aos poucos | Sem alarme no período de observação |
| 7. Voltar atrás | Automático, se um alarme disparar | Versão anterior no ar |

### Regras

- **Sem chave da AWS no GitHub.** A esteira pede um acesso temporário por [OIDC](https://docs.github.com/en/actions/how-tos/secure-your-work/security-harden-deployments/oidc-in-aws), limitado a este repositório e ao ambiente.
- **Atenção na configuração:** repositórios criados depois de 15 de julho de 2026 usam um identificador com números fixos do dono e do repositório. Este é de 26 de dezembro de 2026, então os exemplos antigos não servem.
- **Banco:** a migração funciona com a versão anterior do código. Remover uma coluna leva duas publicações.
- **Terraform:** estado remoto com trava, um por ambiente. O plano aprovado é o plano aplicado.

### Ordem

1. Criar as imagens e testar na máquina local. **Feito:** `scripts/smoke-images.sh`. A lista de componentes, o atestado e a busca de falhas conhecidas entram com a publicação.
2. Conta com alerta de gasto, antes de qualquer recurso.
3. Acesso por OIDC, só leitura, com `terraform plan`.
4. Ambiente de teste, destruído depois do uso.
5. Produção só se houver motivo. Para estudo, um ambiente pode bastar.

Os serviços estão na [ADR 0010](../adr/0010-aws-services-by-need.md): gateway e `bed-service` em ECS com Fargate, banco no RDS. A web fica em S3 com CloudFront, com o custo estimado na [ADR 0011](../adr/0011-web-hosting.md). O custo é conferido de novo antes de criar.

## 5. Mudanças com IA

### Código escrito com ajuda de IA

- Passa pela mesma esteira, sem atalho.
- O autor lê cada linha e explica a mudança no PR.
- PR pequeno, porque a IA produz mais código do que uma pessoa revisa bem. A [DORA](https://dora.dev/capabilities/working-in-small-batches/) trata lotes pequenos como prática essencial.

### Funções de IA do produto, a partir da fase 3

| Barreira | Avança quando |
|---|---|
| Perguntas de referência, com resposta conhecida | O acerto não cai em relação à versão atual |
| Perguntas de saúde | A AIDA recusa todas as do conjunto de teste |
| Previsão de ocupação | Erra menos que a regra simples |
| Custo e tempo por resposta | Dentro do limite definido antes |

Modelo, instrução e dados de teste têm versão no repositório. Trocar qualquer um é um PR.

## 6. Como medir

| Medida | Como obter hoje |
|---|---|
| Tempo do primeiro commit ao merge | Datas do PR |
| Frequência de merge na `main` | Histórico do Git |
| Merges que precisaram de correção ou reversão | PRs `fix` e `revert` |
| Tempo para a `main` voltar a passar | Histórico da CI |

Sem meta até haver um mês de dados.

## 7. Versões

Cada versão é uma marca (*tag*) na `main` e uma página em [releases](https://github.com/vynnydev/hospital-bed-platform/releases), com o que funciona e o que ainda falta. O produto inteiro tem um número só, no formato do [versionamento semântico](https://semver.org/lang/pt-BR/).

| Número | Quando sobe |
|---|---|
| `0.x.0` | Uma parte do ciclo do leito fica completa. Várias entregas formam uma versão |
| `0.x.y` | Correção de falha em uma versão já criada |
| `1.0.0` | Fase 1 inteira na tela, com login |

- **Antes de criar:** `ci-passed` verde no commit marcado.
- **Não gera versão:** mudança só de documentação ou de protótipo.
- **O número nos arquivos** (`package.json` e `pyproject.toml`) muda no último PR da versão.
- Uma versão criada não muda de lugar. Se houver erro, sai outra.

| Versão | Conteúdo |
|---|---|
| `v0.1.0`, 31/12/2026 | Mapa e internação na tela. Bloqueio e limpeza nos serviços |
| `v0.2.0`, planejada | Alta, e as telas de bloqueio, limpeza e alta: o ciclo do leito inteiro no navegador |
| `v0.3.0`, planejada | Reserva, transferência e histórico |

## 8. O que não fazer agora

- **Esteira reutilizável em outro repositório:** só com um segundo projeto que precise dela.
- **Publicação automática:** ainda não há onde publicar.
- **Meta de cobertura de testes:** o número sobe sem provar que a regra funciona. A prova dos 50 pedidos vale mais.
- **Rodar só o app que mudou:** a CI leva cerca de um minuto.
