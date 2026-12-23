# Arquitetura inicial

## Escopo da fase 1

O Fokus Trader é uma aplicação web de acompanhamento gráfico e simulação. O primeiro recorte contempla NYSE e Nasdaq; B3 não faz parte da fase inicial. Não serão enviadas ordens a uma corretora nesta fase. O saldo de demonstração começa em R$ 10.000,00 e permanece em BRL; operações sobre ativos cotados em USD exigem uma taxa USD/BRL validada.

## Componentes

- **Aplicação web:** Laravel 13, PHP 8.3 e Vite, interface em português.
- **Persistência:** estado privado do trader e logs técnicos em arquivos JSON dentro de `storage/app/private`, sob o usuário da aplicação. O acesso às APIs depende da autenticação HTTP já aplicada pelo Nginx; payload limitado a 1 MB e entradas com retenção operacional de 30 dias.
- **Hospedagem:** mesmo VPS do Fokus Cloud, no subdomínio `trader.fokuscloud.com.br`; homologação protegida por autenticação HTTP no Nginx e TLS via Cloudflare.
- **Mercado:** Alpaca Basic com feed IEX é o provedor escolhido para a fase 1 de simulação. Identificar a origem como IEX e não descrever os dados como consolidados de NYSE/Nasdaq. Finnhub permanece documentado como alternativa não autorizada para candles na conta testada.
- **Interface:** painel com saldo demo, navegação para mercados, gráficos, estratégias, sinais, histórico e configurações. A seleção terá até dez ações por bolsa, com revisão a cada três horas e remoção de símbolos sem cobertura adequada.

## Regras para integração de dados

1. Não exibir preço, candle, ativo como negociável nem estado de mercado aberto sem origem e horário de atualização verificáveis.
2. Expor claramente desconexão, atraso ou cobertura insuficiente. A interface identifica a origem IEX e deixa visíveis os estados sem dados.
3. Confirmar termos/licença aplicáveis ao Alpaca Basic IEX para exibição, processamento e armazenamento. Não chamar o feed de consolidado e não ativar fallback sem validar a outra fonte.
4. USD/BRL usa taxa de referência diária Frankfurter baseada no BCE. Consultar a cada três horas, mostrar a data efetiva e avisar que pode haver atraso de um dia útil. Bloquear simulação em USD quando a cotação estiver ausente ou tiver mais de 96 horas; registrar taxa, fonte e data efetiva congeladas no trade.
5. Calcular velas e indicadores com timestamps em UTC, apresentando sessões no fuso `America/New_York`.

`App\\Services\\MarketData\\AlpacaMarketDataClient` usa autenticação server-side, força `feed=iex`, lê candles de 1 minuto em páginas e obtém últimas negociações para lotes de até 30 símbolos. Credenciais ficam em `APCA_API_KEY_ID` e `APCA_API_SECRET_KEY`; não devem ser passadas ao navegador. REST e WebSocket foram validados com credenciais reais; ver [alpaca-poc.md](alpaca-poc.md). A interface verifica a idade do último trade e identifica a origem IEX.

O worker `npm run market:stream:alpaca -- AAPL,MSFT` mantém o WebSocket IEX no servidor e grava o último estado em `storage/app/private/alpaca-iex-stream.json`. A rota de negociações lê primeiro esse estado e usa REST quando o worker não está conectado. Rotas limitadas por taxa estão disponíveis em `/api/market/iex/trades` e `/api/market/iex/bars`; ambas respondem somente a dados IEX. No VPS, o worker está ativo como serviço systemd e as páginas e APIs estão atrás de autenticação HTTP no Nginx.

O estado de NYSE/Nasdaq vem do endpoint autenticado Alpaca Trading API `/v2/clock`, servido pela rota `/api/market/sessions` e consultado a cada minuto. O calendário `/v2/calendar` fornece abertura e fechamento regular por data, incluindo feriados e pregões curtos, e é usado para filtrar candles. Se a fonte falhar, a UI exibe estado indisponível em vez de inferir. A resposta de clock não distingue pré/pós-mercado; quando o pregão regular está fechado, a UI deixa explícito que não confirmou esses estados.

O catálogo de ações usa `/v2/assets` filtrado por listagem ativa NYSE/Nasdaq e `/stocks/bars` de um dia com `feed=iex`. O comando `php artisan market:catalog:refresh` escolhe até dez por bolsa pelo volume IEX médio dos 30 dias, requer dados na última sessão concluída e cobertura de pelo menos 80% das sessões concluídas. O arquivo fica em `storage/app/private/market-catalog.json`; o timer systemd `fokus-market-catalog.timer` refaz a seleção a cada três horas. O endpoint `/api/market/catalog` só serve a última seleção disponível. A classificação de ação ordinária/ADR usa os descritores do nome devolvido pela Alpaca e exclui termos de ETF/fundo/preferencial; validar esta classificação antes de considerar o catálogo final.

As preferências locais `fokus-trader-*` sincronizam em `/api/trader/state` e são armazenadas em `storage/app/private/trader-state.json`; inclui saldo demo, operações, notificações, estratégias, sinais, favoritos e layouts. O cliente hidrata o estado ao iniciar e consulta alterações remotas a cada 30 segundos. `/api/trader/client-errors` aceita somente código técnico e componente, remove entradas com mais de 30 dias e não recebe texto de operação nem dados pessoais.

O adaptador anterior `App\\Services\\MarketData\\FinnhubClient` fica disponível apenas para referência de POC; a conta testada não teve acesso a candles e Finnhub não é a fonte ativa. Consulte [finnhub-poc.md](finnhub-poc.md) e [data-provider-options.md](data-provider-options.md).

## Agregação de candles

`App\\MarketData\\CandleAggregator` recebe candles-base de um minuto e a abertura da sessão da bolsa. Os intervalos de 2, 5 e 15 minutos são alinhados a essa abertura, e não ao relógio local do servidor. A agregação preserva open do primeiro candle, high/low extremos, close do último e soma de volume. Grupos incompletos são omitidos para manter lacunas visíveis, sem preencher preços artificiais. O endpoint consulta até 30 dias de candles IEX e acrescenta uma vela em formação separada, agregada dos trades atuais apenas quando a sequência desde o início do grupo é completa. A UI atualiza o gráfico periodicamente, distingue a vela corrente, mostra contagem regressiva e emite `fokus:candle-closed` apenas quando a série confirma seu fechamento.

## Segurança e configuração

Chaves de provedores devem ficar em variáveis de ambiente no servidor e nunca no bundle do navegador. O `.env` não deve ser versionado. O deploy deve usar HTTPS, sessão segura e usuário de banco com privilégios restritos.

## Pendências de produto e operação

- A POC da conta Finnhub está registrada em [finnhub-poc.md](finnhub-poc.md); candles receberam HTTP 403 e a última cotação disponível no pré-mercado era do fechamento anterior.
- Confirmar termos/licença aplicáveis ao Alpaca IEX para exibição, processamento e armazenamento. A conexão está validada; Alpaca Basic é IEX em tempo real, não cobertura consolidada das bolsas.
- Fechar o catálogo de ativos por volume médio e cobertura observados no plano IEX.
- A aplicação mantém `localStorage` como cache no navegador e sincroniza as mesmas preferências ao estado privado no VPS.
- Inventário de CPU/RAM/disco do VPS.
- Regras finais da simulação: duração de operação, taxas, execução e tratamento de saldo insuficiente.

Consulte [phase-1-specification.md](phase-1-specification.md) para o escopo funcional consolidado e as decisões atuais.
