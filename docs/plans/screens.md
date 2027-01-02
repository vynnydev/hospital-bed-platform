# Plano de telas

> Uma tela ou seção para cada funcionalidade. "Protótipo" quer dizer desenhada com dados simulados, sem código de produto.
> O que está em andamento continua em [phase-1-beds.md](phase-1-beds.md). As regras de saúde e IA estão em [clinic-vision.md](clinic-vision.md).

## 1. Base, em todas as telas

| Funcionalidade | Onde fica | Situação | Pronta quando |
|---|---|---|---|
| Login | Primeira tela | Protótipo, qualquer senha entra e nada é guardado | Senha com hash no servidor, sessão segura e bloqueio de tentativas |
| Instrutor | Abre depois do login e nas configurações do usuário | Protótipo | A escolha de não ver mais acompanha o usuário |
| Usuário logado, pessoa ou grupo | Círculo com o rosto, no canto direito | Protótipo, login simulado | Cada perfil só acessa o que precisa, e a API confere |
| Configurações do usuário | Menu do usuário | Protótipo: tema, tamanho da letra, movimento | A escolha acompanha o usuário em outro computador |
| AIDA | Esfera no canto inferior | Protótipo por regras, sem IA | Consulta dados com ferramentas só de leitura e recusa pergunta de saúde |
| Notificações | Ao lado do usuário | A desenhar | Aviso chega sem recarregar a página |

## 2. Rede

| Tela | O que faz | Situação | Pronta quando |
|---|---|---|---|
| Cidade | Hospitais e clínicas em 3D, busca, cor por vagas ou limpeza | Protótipo | Os números vêm do cadastro |
| Viagem pelos setores | A câmera passa por um setor de cada vez | Protótipo | Funciona com setor criado pelo usuário |
| Configurar unidade | Nome, horário, entradas, setores e módulos | Protótipo | Setor com paciente não pode sair, garantido no serviço |
| Escolha da unidade | Hospital no mapa de leitos, clínica na tela da clínica | Protótipo | A unidade faz parte da permissão do usuário |

## Filas do SUS

| Tela | O que faz | Situação |
|---|---|---|
| Filas, equipe | Vaga que volta, ordem explicada, prazos e cadastros | Protótipo |
| Filas, cidadão | Posição pelo número do pedido, aceite da vaga e forma de aviso | Protótipo |

As filas só existem em hospital público, mesmo com gestão privada. Cada unidade informa quem a administra. Problemas, fontes e limites: [public-health.md](public-health.md).

## Telemedicina

Regras e fontes em [telemedicine.md](telemedicine.md).

| Tela | O que mostra | Situação |
|---|---|---|
| Sala, paciente | Autorização, vídeo, medidas, calendário e pedido de consulta presencial | Protótipo, sem vídeo real |
| Sala, médica | Vídeo, prontuário, medidas e assinatura do registro | Protótipo, sem vídeo real |

## 3. Hospital

| Tela | O que faz | Situação |
|---|---|---|
| Mapa de leitos | Planta e 3D, por andar e área | Planta pronta, com dados do banco. 3D em protótipo |
| Mapa compacto | Todos os leitos do hospital juntos, com o tempo de cada um no estado | Protótipo |
| Voltar no tempo | O mapa compacto como estava em outra hora dos últimos 30 dias, só para ver | Protótipo |
| Ações no mapa | Cartão do leito escolhido: bloquear, desbloquear, registrar a alta e a saída, liberar ou reprovar a limpeza, sempre com confirmação | Bloquear, desbloquear, liberar e reprovar prontos, com dados do banco. Alta e saída em protótipo, fase 1 |
| Internar paciente | Abre no leito livre: pedidos em ordem de espera, alertas e justificativa | Pronta, com dados do banco |
| Ficha do leito | Estado, ações e histórico | Estado, paciente, internação, bloqueio e limpeza prontos. O resto em protótipo, fase 1 |
| Painel | Seis números do hospital, por área, e o tempo da alta ao leito livre | Protótipo, fase 2 |
| Limpeza | Fila por espera, para usar no celular | Pronta, com dados do banco |
| Transferências | Pedido, aprovação e troca | Protótipo, fase 1 |
| Movimentos do dia | Entradas, saídas e transferências previstas para hoje, por área | Protótipo |
| Histórico | Quem fez o quê, quando e por quê, sem o nome do paciente | Protótipo, fase 1 |

## 4. Clínica

| Tela | O que faz | Situação |
|---|---|---|
| Imagem | Regiões marcadas, laudo e assinatura | Protótipo |
| Laboratório | Faixa de referência e liberação | Protótipo |
| Consultório | Pedido de exames e receita, com trava de alergia | Protótipo |
| Farmácia | Leitura da embalagem com conferência, estoque | Protótipo |
| WhatsApp | Mensagens, horário e atendentes por unidade | Protótipo |
| Paciente | O que o médico liberou, autorização de IA | Protótipo |
| Financeiro | Mês, contas e glosas, custos por área e custo do sistema | Protótipo |
| Central de IA | Modelos, risco e comparação | Protótipo |
| Ajustes | Módulos e permissões | Protótipo |

## 5. Ideias para depois

| Tela | Por que ajudaria | O que falta decidir |
|---|---|---|
| Site de apresentação | Explica o produto e leva ao login | Fazer depois da primeira função com dados do banco |
| Vídeo de demonstração | Mostra as funções principais em pouco tempo | Gravar depois do primeiro PR |
| Agenda | Marca consulta e alimenta os lembretes do WhatsApp | Regras de horário e encaixe |
| Escala da equipe | Mostra quem está em cada setor | Dado de trabalho: quem pode ver |
| Registro de acessos | O paciente vê quem abriu os dados dele | Por quanto tempo guardar |
| Relatórios | Exporta o mês para planilha | Quais números a gestão usa |
| Inventário dos quartos | O quarto em 3D já mostra objetos simulados | Quem cadastra e confere |

## 6. Ordem

1. Terminar a fase 1: mapa, internação, limpeza e transferência com dados do banco.
2. Usuários, perfis e unidades, porque todas as outras telas dependem de permissão.
3. Cidade e configuração da unidade, sobre o mesmo cadastro.
4. AIDA consultando dados, medida contra a busca por palavras.
5. Filas, depois de conversar com quem trabalha com regulação.
6. Módulos da clínica, um por vez, na ordem de [clinic-vision.md](clinic-vision.md).

Cada tela vira uma branch própria, com critério de pronto, só quando chegar a vez dela.

## 7. Decisões do protótipo

- **A cidade não indica "o melhor hospital".** Ela mostra vagas, setores e bairro. Escolher hospital por doença é decisão de saúde.
- **Fechar antes de tirar.** Um setor para de receber, os pacientes são transferidos e só então ele sai.
- **Um cadastro só.** Cidade, mapa, clínica, viagem e AIDA leem as mesmas unidades, em `docs/prototypes/network.js`.
- **Esfera sem biblioteca.** A imagem é pequena, calculada poucas vezes por segundo, e para com a aba escondida ou com movimento reduzido.
