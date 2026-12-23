# POC Alpaca Basic IEX

Teste feito em 23/12/2026 com credenciais de conta Paper mantidas somente no `.env` local. Nenhum valor de credencial aparece neste documento ou foi adicionado ao Git.

## Resultados observados

| Recurso | Resultado |
| --- | --- |
| REST — última negociação AAPL com `feed=iex` | HTTP 200; trade encontrado; código de bolsa `V` (IEX); timestamp `2026-12-22T20:59:59.949393995Z` |
| REST — candles AAPL `1Min` com `feed=iex` | HTTP 200; 807 candles no intervalo consultado; timestamps de `2026-12-21T13:04:00Z` a `2026-12-22T20:59:00Z` |
| REST — catálogo Paper de ações ativas | HTTP 200; 14.423 ativos `us_equity`; 2.840 listados como NYSE e 5.582 como Nasdaq |
| WebSocket `wss://stream.data.alpaca.markets/v2/iex` | Conexão aceita; autenticação bem-sucedida; assinatura de trades e barras de AAPL aceita |

O teste ocorreu durante o pré-mercado e não recebeu novo trade após a assinatura; portanto, a transmissão de eventos durante o pregão regular ainda precisa ser observada. As respostas REST retornaram dados do fechamento anterior, não um preço atual naquele instante.

## Interpretação

As credenciais Alpaca Basic funcionam para REST e WebSocket IEX. Isso valida acesso à fonte IEX, mas não comprova cobertura consolidada NYSE/Nasdaq. A tela deve sinalizar a origem IEX e tratar trades sem atualização como dados atrasados. Não apresentar preço antigo como cotação atual.

## Próximos itens técnicos

- Implementar worker persistente/reconexão do WebSocket no ambiente de produção.
- Observar trades e barras durante um pregão regular, medindo idade, latência e lacunas.
- Definir autenticação do usuário antes de expor endpoints de dados no app; as credenciais Alpaca não podem sair do servidor.
- Filtrar o catálogo por ações/ADRs elegíveis e selecionar favoritos pela liquidez média da janela definida.
