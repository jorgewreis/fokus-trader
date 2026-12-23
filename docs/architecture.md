# Arquitetura inicial

## Escopo da fase 1

O Fokus Trader é uma aplicação web de acompanhamento gráfico e simulação. O primeiro recorte contempla NYSE e Nasdaq; B3 não faz parte da fase inicial. Não serão enviadas ordens a uma corretora nesta fase. O saldo de demonstração começa em R$ 10.000,00 e permanece em BRL; operações sobre ativos cotados em USD exigem uma taxa USD/BRL validada.

## Componentes

- **Aplicação web:** Laravel 13, PHP 8.3 e Vite, interface em português.
- **Persistência:** serviço de banco existente no VPS Hostinger, com banco e credencial exclusivos para o Fokus Trader.
- **Hospedagem:** mesmo VPS do Fokus Cloud; subdomínio ainda precisa ser escolhido e validado.
- **Mercado:** Alpaca Basic com feed IEX é o provedor escolhido para a fase 1 de simulação. Identificar a origem como IEX e não descrever os dados como consolidados de NYSE/Nasdaq. Finnhub permanece documentado como alternativa não autorizada para candles na conta testada.
- **Interface:** painel com saldo demo, navegação para mercados, gráficos, estratégias, sinais, histórico e configurações. A lista de ativos será limitada a dez favoritos e atualizada a cada três horas, após fonte/cobertura confirmadas.

## Regras para integração de dados

1. Não exibir preço, candle, ativo como negociável nem estado de mercado aberto sem origem e horário de atualização verificáveis.
2. Expor claramente desconexão, atraso ou cobertura insuficiente. A interface atual mantém esses estados visíveis enquanto o provedor não está validado.
3. Confirmar quais endpoints e símbolos Finnhub cobrem NYSE/Nasdaq em tempo real para a licença disponível. Definir o comportamento de fallback e limites de requisição antes de habilitar atualização contínua.
4. Selecionar fonte e regra de validade para USD/BRL. Bloquear simulação em USD quando a taxa estiver ausente ou além do limite de idade aprovado.
5. Calcular velas e indicadores com timestamps em UTC, apresentando sessões no fuso `America/New_York`.

`App\\Services\\MarketData\\AlpacaMarketDataClient` usa autenticação server-side, força `feed=iex`, lê candles de 1 minuto em páginas e obtém últimas negociações para lotes de até 30 símbolos. Credenciais ficam em `APCA_API_KEY_ID` e `APCA_API_SECRET_KEY`; não devem ser passadas ao navegador. Uma chamada REST de trade e candles e uma autenticação/inscrição WebSocket reais foram validadas; ver [alpaca-poc.md](alpaca-poc.md). A interface ainda deve verificar idade do último trade e exibir a origem IEX.

O worker `npm run market:stream:alpaca -- AAPL,MSFT` mantém o WebSocket IEX no servidor e grava o último estado em `storage/app/private/alpaca-iex-stream.json`. A rota de negociações lê primeiro esse estado e usa REST quando o worker não está conectado. Rotas limitadas por taxa estão disponíveis em `/api/market/iex/trades` e `/api/market/iex/bars`; ambas respondem somente a dados IEX. O exemplo de serviço Supervisor fica em `deploy/supervisor/fokus-alpaca-iex.conf.example`. Adaptar caminhos/usuário e configurar autenticação da aplicação antes de expor os endpoints na implantação pública.

O adaptador anterior `App\\Services\\MarketData\\FinnhubClient` fica disponível para POC de status, feriados, símbolos e candles, mas a conta testada não teve acesso a candles. Consulte [finnhub-poc.md](finnhub-poc.md) e [data-provider-options.md](data-provider-options.md).

## Agregação de candles

`App\\MarketData\\CandleAggregator` recebe candles-base de um minuto e a abertura da sessão da bolsa. Os intervalos de 2, 5 e 15 minutos são alinhados a essa abertura, e não ao relógio local do servidor. A agregação preserva open do primeiro candle, high/low extremos, close do último e soma de volume. Grupos incompletos são omitidos para manter lacunas visíveis, sem preencher preços artificiais. O serviço ainda aguarda a conexão com o adaptador de dados após a POC Finnhub.

## Segurança e configuração

Chaves de provedores devem ficar em variáveis de ambiente no servidor e nunca no bundle do navegador. O `.env` não deve ser versionado. O deploy deve usar HTTPS, sessão segura e usuário de banco com privilégios restritos.

## Pendências que bloqueiam dados reais

- A POC da conta Finnhub está registrada em [finnhub-poc.md](finnhub-poc.md); candles receberam HTTP 403 e a última cotação disponível no pré-mercado era do fechamento anterior.
- Confirmar licença, cobertura, limites e acesso a candles intraday da conta Finnhub.
- Alternativas e limitações de uso estão registradas em [data-provider-options.md](data-provider-options.md); Alpaca Basic é IEX em tempo real, não cobertura consolidada das bolsas.
- Provedor cambial, frequência e tolerância de atraso USD/BRL.
- Nome do subdomínio, inventário de CPU/RAM/disco do VPS e plano operacional de deploy.
- Regras finais da simulação: duração de operação, taxas, execução e tratamento de saldo insuficiente.
