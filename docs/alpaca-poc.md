# POC Alpaca Basic IEX

Teste feito em 23/12/2026 com credenciais Alpaca mantidas no ambiente do servidor. Nenhum valor de credencial aparece neste documento ou foi adicionado ao Git.

## Resultados observados

| Recurso | Resultado |
| --- | --- |
| REST — última negociação AAPL com `feed=iex` | HTTP 200; trade encontrado; código de bolsa `V` (IEX); timestamp `2026-12-22T20:59:59.949393995Z` |
| REST — candles AAPL `1Min` com `feed=iex` | HTTP 200; 807 candles no intervalo consultado; timestamps de `2026-12-21T13:04:00Z` a `2026-12-22T20:59:00Z` |
| REST — catálogo Paper de ações ativas | HTTP 200; 14.423 ativos `us_equity`; 2.840 listados como NYSE e 5.582 como Nasdaq |
| WebSocket `wss://stream.data.alpaca.markets/v2/iex` | Conexão aceita; autenticação bem-sucedida; assinatura de trades e barras de AAPL aceita |
| Worker Node local | Autenticou e confirmou assinatura de trades e barras de AAPL; registrou `connected` em `storage/app/private/alpaca-iex-stream.json` |
| Endpoint da aplicação `/api/market/iex/trades?symbols=AAPL` | HTTP 200; retornou trade IEX recebido pelo worker, com idade de 2 segundos e estado `connected` |

Em 23/12/2026 às 17:06 UTC, durante o pregão regular, o worker ativo no VPS continuava autenticado e subscrito somente em AAPL. O snapshot apresentava último trade IEX com idade de 4 segundos e última barra IEX com idade de 67 segundos. Essa medição comprova funcionamento naquele instante, não uma garantia contínua de latência. A verificação de implantação confirmou depois a unidade `fokus-alpaca-iex.service` ativa e habilitada no systemd, com reinício automático e acesso restrito ao arquivo privado do snapshot.

O primeiro teste do WebSocket ocorreu no pré-mercado e não recebeu novo trade após a assinatura. Em conexões posteriores, inclusive durante o pregão regular, o worker recebeu trades e barras IEX. As respostas REST históricas observadas terminavam antes da consulta em tempo real; o plano Basic documenta uma limitação para os últimos 15 minutos no histórico. A atualização de último trade é feita pela rota separada de trades.

## Interpretação

As credenciais Alpaca Basic funcionam para REST e WebSocket IEX. Isso valida acesso à fonte IEX, mas não comprova cobertura consolidada NYSE/Nasdaq. A tela deve sinalizar a origem IEX e tratar trades sem atualização como dados atrasados. Não apresentar preço antigo como cotação atual.

## Próximos itens técnicos

- Continuar medindo idade, latência e lacunas em pregões regulares; um snapshot isolado não garante disponibilidade.
- Definir autenticação do usuário antes de expor endpoints de dados no app; as credenciais Alpaca não podem sair do servidor.
- Filtrar o catálogo por ações/ADRs elegíveis e selecionar favoritos pela liquidez média da janela definida.
- Seguir a restrição registrada em `docs/alpaca-basic-license-review.md`: não ampliar distribuição ou retenção de dados sem esclarecer os termos escritos aplicáveis.

O worker pode ser executado com `npm run market:stream:alpaca -- AAPL,MSFT`. Ele exige os dois campos `APCA_API_KEY_ID` e `APCA_API_SECRET_KEY` no ambiente do servidor. A unidade versionada em `deploy/systemd/fokus-alpaca-iex.service` corresponde à implantação atual no VPS. O catálogo de ativos e o feed IEX permanecem dados distintos: o stream é limitado a 30 símbolos configurados, sem alegação de consolidação SIP.

## Sessões e vela corrente — REI-907/909

- O relógio Alpaca informa somente estado e próximos eventos do pregão regular. A resposta identifica `scope=regular`; quando fechado, a interface mostra que pré/pós-mercado não foram confirmados.
- O histórico de candles usa `/v2/calendar` para filtrar cada data pelo horário real de abertura e fechamento, incluindo feriados e sessões curtas; não aplica uma suposição fixa de fechamento às 16h.
- O worker agrega cada trade IEX em uma vela corrente OHLCV por símbolo e minuto, com volume deduplicado por identificador/timestamp. Reconexão limpa a vela em formação para não atravessar lacunas.
- A API de candles fornece a vela corrente separada do histórico. Só a fornece quando a assinatura cobre o minuto desde seu início, a sessão está no calendário e o último trade tem menos de 30 segundos. Para intervalos maiores, exige candles-base contínuos desde o início do grupo; do contrário, deixa lacuna.
- O gráfico atualiza a cada 15 segundos, diferencia visualmente a vela em formação e mostra a contagem regressiva. Ao encontrar a mesma vela fechada no histórico, emite o evento DOM `fokus:candle-closed` para consumidores de análise.
- Verificação integrada no VPS (23/12/2026, 17:56 UTC): o clock real informou pregão regular aberto e próximo fechamento às 16:00 ET. O controller de candles respondeu HTTP 200, com origem IEX, 9 candles no recorte de 10 minutos e uma `formingBar` OHLCV ativa atualizada pelo worker.
