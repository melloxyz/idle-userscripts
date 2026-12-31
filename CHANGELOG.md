# Changelog

## Moon Rewards 1.0.3

- Preferências persistentes por perfil, com confirmação de gravação e aviso de falha.
- Novo padrão automático a cada 5 minutos, aplicado uma vez ao migrar de versões anteriores.
- Falhas pausam o ciclo sem apagar a preferência automática. Pausa persistente até retomada explícita.
- Painel mais compacto, indicador de estado e botão de fechar sem interromper o ciclo.
- 12 testes simulados de regressão; integração real ainda não validada.

## Moon Rewards 1.0.2

- Painel arrastável pelo cabeçalho, com suporte às setas do teclado.
- Posição salva localmente e limitada às dimensões da tela.
- Dois testes adicionais de movimentação e restauração de posição.

## Moon Rewards 1.0.1

- Corrige a montagem e a posição do painel antes de registrar o ícone no dock do MoonTools.
- Mantém o painel flutuante visível se o registro falhar.
- Adiciona quatro testes de regressão com respostas simuladas.

## Moon Rewards 1.0.0

- Resgate de missões e trilhas do Moon Pass em sequência.
- Resgate opcional de diárias e semanais.
- Modo automático configurável, desativado por padrão.
- Painel flutuante, integração MoonTools e configurações persistentes.
- Proteção contra execução duplicada e nenhuma ação de compra.
- 13 cenários simulados aprovados; teste real pendente.
