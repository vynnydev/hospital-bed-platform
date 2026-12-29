# Visão: clínicas, exames, WhatsApp e IA

> Situação: visão desenhada em protótipo em dezembro de 2026. Nada disto está no código do produto.
> A fase atual continua a mesma: [phase-1-beds.md](phase-1-beds.md).

Todas as telas: [screens.md](screens.md). Protótipo: `docs/prototypes/clinic.html`. Cada sala da clínica em 3D abre a tela de um módulo.

![Clínica em 3D, com uma sala para cada módulo](../images/clinic-3d.png)

## Módulos

| Sala | O que faz | Quem decide | Tipo |
|---|---|---|---|
| WhatsApp | Lembretes, confirmação e passagem para uma pessoa, por unidade | Administrador configura, recepção atende | Gestão |
| Financeiro | [Recebido, contas dos planos e do SUS, glosas e custos](finance.md) | Administrador | Gestão |
| Ajustes | Módulos ligados e permissões por perfil | Administrador | Gestão |
| Paciente | Consultas, exames e receitas liberados, autorização de IA | Paciente | Dado de saúde |
| Farmácia | Estoque, receitas assinadas, leitura de embalagem por foto | Farmácia confere | Saúde |
| Consultório | Pedido de exames e receita | Médico assina | Saúde |
| Laboratório | Resultados e faixa de referência | Médico libera | Saúde |
| Imagem | Exame com regiões marcadas e laudo | Médico assina | Saúde |
| Central de IA | Modelos, risco, comparação e liga ou desliga | Administrador liga, médico vê | IA |

## Regras que valem para todos

1. A IA aponta, lê ou organiza. Ela não sugere remédio, dose, diagnóstico nem conduta. A única exceção é o [estudo de IA clínica](clinical-ai.md), separado e com pacientes fictícios.
2. Laudo, receita e resultado só saem depois da ação de um médico.
3. O paciente sabe quando há IA e pode recusar.
4. Um modelo só entra se errar menos que a regra simples, no mesmo conjunto de teste.
5. Cada perfil abre só as salas de que precisa. O administrador não vê exame nem receita.
6. O WhatsApp avisa que existe um exame liberado, mas não mostra o resultado.
7. Dados 100% sintéticos. Nenhum exame ou paciente real.

## O que as normas pedem

- **IA na medicina:** a [Resolução CFM 2.454/2026](https://sistemas.cfm.org.br/normas/arquivos/resolucoes/BR/2026/2454_2026.pdf) garante ao paciente o direito de ser informado e proíbe delegar à IA a comunicação de diagnóstico, prognóstico ou decisão terapêutica sem mediação humana. Os sistemas são classificados em risco baixo, médio, alto ou inaceitável. O risco mostrado no protótipo é uma proposta nossa.
- **Receita digital:** a Resolução CFM 2.299/2021 trata da assinatura digital com certificado ICP-Brasil. Conferir o texto vigente antes de implementar.
- **Software como dispositivo médico:** a RDC 657/2022 da Anvisa deixa de fora o software só de gestão. Marcar exames e apoiar a receita pode precisar de regularização. Opções e condições em [clinical-ai.md](clinical-ai.md).
- **WhatsApp:** a política da Meta tem restrições para dados de saúde e medicamentos. Conferir o texto vigente antes de integrar.

## Ordem proposta

| Ordem | Entrega | Por que nesta posição |
|---|---|---|
| 1 | Leitos (fase 1) | É a base e já está em andamento |
| 2 | Login, perfis e unidades (hospital ou clínica) | Todos os módulos dependem de permissão |
| 3 | Financeiro | É gestão, com regras conhecidas |
| 4 | WhatsApp de agenda, primeiro com um simulador | É gestão, sem conteúdo de saúde |
| 5 | Área do paciente | Precisa dos perfis e do registro de acessos |
| 6 | Leitura de embalagem e de resultados em PDF | Primeira IA que dá para medir contra uma regra simples |
| 7 | Regiões em exames de imagem | Só como estudo, com base pública e licença conferida |
| 8 | Receita e laudo com assinatura | Só com médico, advogado e norma conferida |

Cada módulo vira serviço próprio só quando tiver funcionalidade e dados próprios, como diz a [decisão 0001](../adr/0001-gateway-and-services.md).

## Quando não fazer

- **Tudo ao mesmo tempo:** nove módulos pela metade valem menos que um funcionando.
- **Uso com paciente real:** só depois de revisão médica, jurídica e de segurança.
