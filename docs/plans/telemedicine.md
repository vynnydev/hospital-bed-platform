# Telemedicina

> Situação: protótipo de dezembro de 2026, com pessoas e medidas inventadas. Não há chamada de vídeo real.
> Protótipo: `docs/prototypes/telemedicine.html`.

![Sala de vídeo com medidas, calendário e próximas consultas](../images/telemedicine.png)

## O que foi desenhado

| Parte | Paciente | Médica |
|---|---|---|
| Antes de entrar | Autoriza o vídeo, testa a câmera ou prefere presencial | Vê se o paciente autorizou |
| Chamada | Câmera, microfone, legendas, só áudio e tela cheia | Os mesmos controles |
| Ao lado | Medidas, calendário e direito ao presencial | Prontuário, medidas e calendário |
| Depois | Resumo liberado pela médica | Assina o registro e pode indicar consulta presencial |

A câmera do teste aparece só na própria tela. Nada é gravado nem enviado.

## Regras, com fonte

| Regra | Fonte |
|---|---|
| O paciente autoriza, pode recusar e pode pedir atendimento presencial | [Lei 14.510/2022](https://www2.camara.leg.br/legin/fed/lei/2022/lei-14510-27-dezembro-2022-793576-publicacaooriginal-166678-pl.html), art. 26-A e 26-G |
| O médico pode recusar o vídeo e indicar consulta presencial | [Resolução CFM 2.314/2022](https://sistemas.cfm.org.br/normas/arquivos/resolucoes/BR/2022/2314_2022.pdf), art. 4 |
| O atendimento fica registrado no prontuário | Mesma resolução, art. 3 |
| Em doença crônica ou acompanhamento longo, consulta presencial em até 180 dias | Mesma resolução, art. 6 |
| Receita e atestado a distância têm CRM, dados do paciente, data, hora, assinatura ICP-Brasil e a indicação de telemedicina | Mesma resolução, art. 13 |

O sistema mostra as medidas, mas não interpreta. Emergência é pelo 192, não por esta tela.

## Para virar função real

- Escolher o serviço de vídeo, com estimativa de custo antes.
- Login real, permissão conferida no servidor e registro de cada acesso.
- Assinatura digital do médico.
- Guardar a autorização com data e hora.
- Revisão jurídica e de LGPD.
