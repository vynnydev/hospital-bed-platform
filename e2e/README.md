# Testes do produto inteiro

Abrem a web pronta em um navegador de verdade. É a única pasta que conhece várias partes: constrói os aplicativos da web e usa o código do gateway.

- `*.e2e.ts`: rodam em qualquer máquina. Só o serviço de leitos é simulado, em `bed-service.ts`.
- `*.smoke.ts`: gravam no banco e só rodam na CI, com `scripts/smoke.sh`.

Como instalar e rodar: [guia de uso](../docs/runbooks/run-locally.md#testes-no-navegador).
