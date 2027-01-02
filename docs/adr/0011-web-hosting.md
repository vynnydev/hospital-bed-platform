# 0011. Web em S3 com CloudFront

- **Situação:** aceita em 29/12/2026. **Nenhum recurso foi criado.**
- **Vale para:** a demonstração na AWS, em `us-east-2` (Ohio)
- **Complementa:** [0010](0010-aws-services-by-need.md)

## Contexto

- A web são arquivos estáticos. Ela chama `/api/graphql` **no mesmo endereço**, no `gateway-client.ts` de cada aplicativo.
- Ainda não há login. A API não pode ficar aberta à internet.
- Não há domínio próprio.
- A web será dividida em aplicativos publicados em separado (microfrontends).

## Decisão

**S3 com CloudFront, e um balanceador interno que só o CloudFront alcança.**

| Pedido | Caminho |
|---|---|
| Página, estilo e imagem | CloudFront → S3 privado |
| `/api/*` | CloudFront → balanceador interno → gateway → `bed-service` → RDS |

- **API sem porta pública:** o recurso [VPC origins](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-vpc-origins.html) liga o CloudFront a um balanceador em sub-rede privada.
- **Só um endereço autorizado:** uma função do CloudFront confere o [IP de quem chama](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/functions-event-structure.html), na página e em `/api/*`. Os outros recebem 403. O IP é informado ao aplicar, nunca no repositório.
- **HTTPS sem domínio:** o endereço `cloudfront.net` já tem certificado.
- **Sem cache em `/api/*`.**

### Arquivos e publicação

Uma pasta por aplicativo, no mesmo S3 e no mesmo CloudFront.

| Arquivo | Cache |
|---|---|
| Páginas da casca, `index.html` e `limpeza.html`, e entrada de cada aplicativo, com nome fixo | O navegador confere sempre |
| Arquivos com hash no nome | Um ano, sem conferir |

- Os arquivos com hash sobem primeiro, e a entrada por último.
- Publicar não apaga a versão anterior: alguém pode estar com a página aberta. A limpeza não pode ser só pela idade.
- **Endereços conhecidos:** `/` entrega `index.html`, e `/limpeza` entrega `limpeza.html`. No S3, a função do CloudFront faz essa troca.
- Arquivo que falta ou endereço desconhecido devolve erro, nunca o `index.html`.
- O mapa de importação fica dentro do HTML. A política de segurança de conteúdo autoriza só ele, pelo hash, sem liberar outros scripts.

## Alternativas

| Opção | Ganho | Por que não |
|---|---|---|
| Amplify novo | Publicação simples e prévia por PR | [Não repassa pedidos a outro servidor](https://docs.aws.amazon.com/amplify/latest/userguide/amplify-gen3-vs-amplify-hosting.html): o endereço único se perderia |
| Amplify Hosting, o anterior | Repassa pedidos | O gateway precisaria de porta pública e de domínio para o HTTPS |
| Só o balanceador, servindo tudo | Menos peças | A web viraria mais um contêiner, e HTTPS pediria domínio |

O que decidiu foi o acesso, não o preço.

## Custo estimado

Preços de tabela de `us-east-2`, conferidos em 29/12/2026, em dólar, sem imposto e sem créditos. Mês de 730 horas.

| Item | Conta | 4 horas | 1 mês ligado |
|---|---|---:|---:|
| [Balanceador](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AWSELB/current/us-east-2/index.csv) | 0,0225/h | 0,09 | 16,43 |
| Uso do balanceador | 0,008/h, com uma unidade cheia, acima do esperado | 0,03 | 5,84 |
| [Dois serviços no Fargate ARM](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonECS/current/us-east-2/index.csv) | 0,25 vCPU e 0,5 GB cada | 0,08 | 14,42 |
| [Banco `db.t4g.micro`](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonRDS/current/us-east-2/index.csv) | 0,016/h | 0,06 | 11,68 |
| Disco do banco, 20 GB | 0,115 por GB no mês | 0,01 | 2,30 |
| [Dois IPs públicos](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonVPC/current/us-east-2/index.csv), dos serviços | 0,005/h cada | 0,04 | 7,30 |
| [Um segredo](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AWSSecretsManager/current/us-east-2/index.csv) | 0,40 no mês | menos de 0,01 | 0,40 |
| CloudFront e função | Na [parte sempre gratuita](https://aws.amazon.com/cloudfront/pricing/pay-as-you-go/) | 0 | 0 |
| S3, imagens e registros | Menos de 1 GB de cada | centavos | menos de 1 |
| **Total** | | **cerca de 0,32** | **cerca de 59** |

Parar os serviços e o banco não zera a conta: balanceador, disco e segredo somam cerca de US$ 19 por mês. Por isso a demonstração é destruída no mesmo dia.

## Consequências

- **Ganho:** uma só entrada, filtrada, e a API fora da internet.
- **Custo:** mais peças no Terraform que o Amplify.
- Os serviços têm IP público para baixar a imagem sem NAT gateway, que cobra [US$ 0,045 por hora](https://aws.amazon.com/vpc/pricing/). O grupo de segurança recusa toda entrada que não venha do balanceador.
- Quem estiver na mesma rede do IP autorizado também entra. **A trava não substitui o login.**

## Falta validar

Nada foi testado na AWS. Na primeira demonstração:

1. `/` e `/limpeza` abrem do IP autorizado, também ao recarregar, e outro endereço responde erro. De outra rede, a página e `/api/graphql` respondem 403.
2. A conta aceita o *VPC origins*. Se não aceitar: balanceador público que só atende o CloudFront, com um segredo no cabeçalho.
3. Publicar um aplicativo não quebra quem está com a página aberta.
4. O navegador aceita o mapa de importação e recusa outro script no HTML.
5. Destruir não deixa sobra.

## Quando rever

- Quando houver login.
- Se a web passar a ter código no servidor: o Amplify volta à mesa.
- Se o preço ou a disponibilidade mudar na hora de criar.
