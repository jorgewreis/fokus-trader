# Opções de dados de mercado

Pesquisa inicial para resolver o bloqueio de candles observado na conta Finnhub atual. Consultada em 23/12/2026. Estas condições vêm das páginas oficiais e podem mudar; conferir termos/licença novamente antes de produção.

## Comparação

| Provedor/plano | O que a fonte oficial informa | Adequação ao Fokus Trader |
| --- | --- | --- |
| Finnhub, conta testada | Status, feriados, símbolos e `/quote` responderam; `/stock/candle` retornou HTTP 403 para 1, 5 e D minutos. A cotação consultada estava no fechamento anterior durante o pré-mercado. | Não atende hoje ao gráfico intraday; WebSocket/termos ainda sem confirmação. Ver [POC](finnhub-poc.md). |
| Alpaca Basic | US stocks/ETFs, dados em tempo real da IEX, até 30 símbolos WebSocket, histórico desde 2016, limitação documentada para os últimos 15 minutos do histórico e 200 chamadas históricas por minuto. | Candidato gratuito para uso individual com uma única fonte de negociação (IEX), sem representar o consolidado NYSE/Nasdaq. O limite de 30 subscrições cobre os ativos prioritários, mas não significa preço de streaming para todo o catálogo. Termos públicos limitam o uso a pessoal/não comercial e não esclarecem especificamente cache privado/derivação; ver revisão em `docs/alpaca-basic-license-review.md`. |
| Alpaca Algo Trader Plus | A tabela consultada indica US stocks/ETFs em todas as bolsas, WebSocket ilimitado e US$ 99/mês. | Cobre melhor o requisito de mercado amplo, mas não satisfaz custo zero. |
| Twelve Data Basic | A página anuncia US$ 0, 8 créditos API/minuto, 800/dia e 8 créditos WebSocket de trial. Os planos individuais são para uso pessoal/interno; a página diz que o acesso de exibição interna é somente visual e proíbe processamento, armazenamento, transformação ou redistribuição programática. | Não usar para gráficos calculados, candles agregados ou análise sem confirmação contratual específica. O uso de 8 créditos WebSocket também precisa de confirmação para 20 ativos. |

## Fontes oficiais

- [Alpaca — Market Data API plans](https://docs.alpaca.markets/us/docs/about-market-data-api)
- [Twelve Data — Individual pricing and terms summary](https://twelvedata.com/pricing)
- [Finnhub — API documentation](https://finnhub.io/docs/api)

## Decisão

O usuário selecionou Alpaca Basic para a fase 1, aceitando a limitação de cobertura IEX. Credenciais, candles, trades REST e WebSocket IEX foram validados; evidências estão em `docs/alpaca-poc.md`. A revisão dos termos confirmou os limites públicos do plano, mas não confirmou licença específica para ampliar retenção/derivação ou distribuição. Manter uso pessoal protegido e bloquear acesso de terceiros até obter clareza escrita. Não apresentar dados IEX como consolidados de NYSE/Nasdaq.
