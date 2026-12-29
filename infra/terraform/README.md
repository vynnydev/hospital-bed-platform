# Terraform

> **Nenhum recurso foi criado.** Aplicar pede estimativa de custo e aprovação antes, a cada vez.

| Pasta | O que faz | Quando sobe |
|---|---|---|
| `account/` | Alerta de gasto da conta: US$ 5 por mês, com aviso em 50%, 80% e 100% | Primeiro, e fica |
| `modules/scheduled-shutdown/` | Desliga a demonstração no horário combinado e toda noite às 23h de Brasília | Junto com a demonstração |

A demonstração terá uma pasta própria. Assim, destruí-la não apaga o alerta.

## O que esperar

- **O alerta avisa, não desliga.** Ele chega horas depois do gasto.
- **Desligar não é destruir.** O balanceador, o disco do banco e o segredo continuam cobrando. Acabou a demonstração, destruir.
- **O desligamento da noite cobre dois esquecimentos:** a demonstração ligada e o banco parado, que a AWS liga de novo depois de sete dias.
- Um desligamento que falha é tentado por até uma hora, e o motivo fica 14 dias em uma fila. Tentar parar um banco já parado também aparece lá: não é problema.

## Dados que não vão para o repositório

O número da conta e o e-mail do alerta não têm valor padrão. Eles ficam em um arquivo `.tfvars`, que o Git ignora, assim como o estado. O número da conta também é uma trava: em outra conta, o Terraform se recusa a continuar.

## Etiquetas

Todo recurso leva `project`, `environment`, `managed-by` e `module`. As três primeiras vêm do provedor, em cada pasta que é aplicada. Nenhuma leva dado pessoal.

## Testar

Os testes usam um provedor simulado: não precisam de conta nem de credencial. Um comando por vez, na raiz do repositório. O primeiro `init` baixa o provedor da AWS, que é grande.

```bash
terraform fmt -check -recursive infra/terraform
```

```bash
terraform -chdir=infra/terraform/account init -backend=false
```

```bash
terraform -chdir=infra/terraform/account validate
```

```bash
terraform -chdir=infra/terraform/account test
```

Para o módulo, repita os três últimos com `infra/terraform/modules/scheduled-shutdown`.

O teste prova o que o código pede à AWS. Ele não prova que a AWS vai desligar tudo: isso só se confere na primeira demonstração.
