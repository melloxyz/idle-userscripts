# Idle Userscripts

Coleção de userscripts de João Mello (@mxrvit) para jogos idle de navegador.

## Scripts disponíveis

| Jogo | Script | Versão | Instalação |
| --- | --- | --- | --- |
| Idle Poke Moon | Moon Rewards | 1.0.6 | [Raw .user.js](https://raw.githubusercontent.com/melloxyz/idle-userscripts/main/scripts/idle-poke-moon/moon-rewards.user.js) |

### Moon Rewards

Resgata missões e trilhas do Moon Pass e, opcionalmente, diárias e semanais prontas. Modo manual ou automático (2 a 120 minutos), ativado por padrão a cada 5 minutos (em cada perfil onde o script for instalado). Na migração da 1.0.2, o novo padrão é aplicado uma vez, preservando a preferência de diárias/semanais e a posição. Não compra níveis, trilhas ou outros itens. Outfits com escolha de versão continuam manuais. Arraste o cabeçalho para mover o painel; a posição é salva localmente. O botão de fechar oculta o painel sem desligar o automático. A migração para 1.0.6 limpa a pausa anterior uma vez, mantendo o modo, intervalo e diárias/semanais selecionados. Ausência de recompensas não pausa o ciclo. Erros reais pausam a execução sem desativar a preferência; um resgate manual bem-sucedido ou reativação do automático retoma o ciclo. O painel informa se o armazenamento local falhou. Em caso de erro, Copiar diagnóstico inclui versão, etapa, status HTTP e mensagem de erro sanitizada; não inclui o corpo da requisição, token de sessão ou resposta completa.

- **Tampermonkey:** abra o link Raw e confirme a instalação na extensão.
- **MoonTools:** copie o link Raw para Ajustes → Automações.
- **Privacidade:** o script usa a sessão do próprio jogo e envia requisições somente para o domínio oficial. Não registra nem transmite credenciais a terceiros.
- **Validação:** 13 cenários simulados na v1.0.0 e 22 testes de regressão na v1.0.6; integração real ainda não validada.

O uso depende da autorização do jogo. Consulte os [termos do Idle Poke Moon](https://idlepokemoon.com.br/termos). Projeto independente, sem afiliação oficial.

## Organização

- `scripts/<jogo>/<script>.user.js` — arquivos instaláveis, sem dependências externas.
- `CHANGELOG.md` — histórico por script.

Antes de publicar alterações, revise permissões, ações da API, segurança, versão no cabeçalho e execute `node --check caminho/do/script.user.js`. Execute também `node --test tests/moon-rewards.test.cjs`. Nunca versionar tokens, cookies, senhas ou dados de contas reais.
