# POC Alpaca Basic IEX

Teste feito em 23/12/2026 com credenciais de conta Paper mantidas somente no `.env` local. Nenhum valor de credencial aparece neste documento ou foi adicionado ao Git.

## Resultados observados

| Recurso | Resultado |
| --- | --- |
| REST — última negociação AAPL com `feed=iex` | HTTP 200; trade encontrado; código de bolsa `V` (IEX); timestamp `2026-12-22T20:59:59.949393995Z` |
| REST — candles AAPL `1Min` com `feed=iex` | HTTP 200; 807 candles no intervalo consultado; timestamps de `2026-12-21T13:04:00Z` a `2026-12-22T20:59:00Z` |
| REST — catálogo Paper de ações ativas | HTTP 200; 14.423 ativos `us_equity`; 2.840 listados como NYSE e 5.582 como Nasdaq |
| WebSocket `wss://stream.data.alpaca.markets/v2/iex` | Conexão aceita; autenticação bem-sucedida; assinatura de trades e barras de AAPL aceita |
| Worker Node local | Autenticou e assinou AAPL; registrou `connected` em `storage/app/private/alpaca-iex-stream.json` |
| Endpoint da aplicação `/api/market/iex/trades?symbols=AAPL` | HTTP 200; retornou trade IEX recebido pelo worker, com idade de 2 segundos e estado `connected` |

O primeiro teste do WebSocket ocorreu no pré-mercado e não recebeu novo trade após a assinatura. Em uma conexão posterior, o worker recebeu um trade IEX e o endpoint local o entregou com idade de 2 segundos. A transmissão durante o pregão regular ainda precisa ser observada. As respostas REST consultadas no primeiro teste retornaram dados do fechamento anterior.

## Interpretação

As credenciais Alpaca Basic funcionam para REST e WebSocket IEX. Isso valida acesso à fonte IEX, mas não comprova cobertura consolidada NYSE/Nasdaq. A tela deve sinalizar a origem IEX e tratar trades sem atualização como dados atrasados. Não apresentar preço antigo como cotação atual.

## Próximos itens técnicos

- Instalar o worker como serviço supervisionado no VPS; use o exemplo em `deploy/supervisor/fokus-alpaca-iex.conf.example` e ajuste usuário/caminhos.
- Observar trades e barras durante um pregão regular, medindo idade, latência e lacunas.
- Definir autenticação do usuário antes de expor endpoints de dados no app; as credenciais Alpaca não podem sair do servidor.
- Filtrar o catálogo por ações/ADRs elegíveis e selecionar favoritos pela liquidez média da janela definida.

O worker pode ser executado com `npm run market:stream:alpaca -- AAPL,MSFT`. Ele exige os dois campos `APCA_API_KEY_ID` e `APCA_API_SECRET_KEY` no ambiente do servidor. A configuração de exemplo do Supervisor reinicia o processo se ele encerrar; ela ainda precisa ser copiada e adaptada ao caminho e ao usuário reais no VPS.
