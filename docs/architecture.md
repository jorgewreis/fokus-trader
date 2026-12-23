# Arquitetura inicial

## Escopo da fase 1

O Fokus Trader é uma aplicação web de acompanhamento gráfico e simulação. O primeiro recorte contempla NYSE e Nasdaq; B3 não faz parte da fase inicial. Não serão enviadas ordens a uma corretora nesta fase. O saldo de demonstração começa em R$ 10.000,00 e permanece em BRL; operações sobre ativos cotados em USD exigem uma taxa USD/BRL validada.

## Componentes

- **Aplicação web:** Laravel 13, PHP 8.3 e Vite, interface em português.
- **Persistência:** estado privado do trader e logs técnicos em arquivos JSON dentro de `storage/app/private`, sob o usuário da aplicação. O acesso às APIs depende da autenticação HTTP já aplicada pelo Nginx; payload limitado a 1 MB e entradas com retenção operacional de 30 dias.
- **Hospedagem:** mesmo VPS do Fokus Cloud, no subdomínio `trader.fokuscloud.com.br`; homologação protegida por autenticação HTTP no Nginx e TLS via Cloudflare.
- **Mercado:** Alpaca Basic com feed IEX é o provedor escolhido para a fase 1 de simulação. Identificar a origem como IEX e não descrever os dados como consolidados de NYSE/Nasdaq. Finnhub permanece documentado como alternativa não autorizada para candles na conta testada.
- **Interface:** painel com saldo demo, navegação para mercados, gráficos, estratégias, sinais, histórico e configurações. O catálogo inclui ações elegíveis de NYSE/Nasdaq com cobertura IEX suficiente, atualizado a cada três horas; favoritos têm limite de dez por usuário.

## Modelo de domínio da fase 1

O modelo conceitual organiza os fluxos, mesmo enquanto a persistência permanece em arquivos JSON privados. Não há tabelas relacionais implantadas nesta fase.

| Entidade conceitual | Responsabilidade e vínculos |
| --- | --- |
| Instrument | Símbolo, bolsa, moeda e estado de cobertura; fonte do MarketDataBar e alvo de Favorite, Signal e DemoTrade. |
| MarketSession | Abertura/fechamento regular de uma bolsa e data, a partir do calendário Alpaca. |
| MarketDataBar | OHLCV, intervalo, timestamp UTC e origem IEX; agregado a partir de barras base de um minuto. |
| IndicatorConfig | Tipo, parâmetros e visibilidade dos indicadores aplicados ao gráfico e às regras. |
| Strategy | Regras de entrada/saída e estado de ativação demo; origina BacktestRun e avaliações de sinal. |
| Signal | Ativo, instante, direção, condições explicáveis e resultado histórico associado. |
| BacktestRun | Execução da estratégia sobre candles disponíveis, período, parâmetros e métricas resultantes. |
| DemoAccount | Saldo BRL, limites diários, fuso e configuração de risco da sessão demo. |
| DemoTrade | Ativo, direção, stake, horário/duração, cotações e resultado; guarda a taxa USD/BRL usada quando aplicável. |
| Favorite | Símbolo acompanhado; limite de dez favoritos por usuário. |
| UserSettings | Preferências de interface, layout, intervalo, acessibilidade e filtros. |

No código atual, saldo, operações demo, estratégias, sinais, favoritos e preferências sincronizados ficam serializados em `storage/app/private/trader-state.json`; o catálogo e o estado do worker têm arquivos próprios. A tabela acima descreve fronteiras conceituais para orientar a futura extração a armazenamento relacional, sem afirmar que tais tabelas já existem. Logs técnicos separados expiram após 30 dias.

A aplicação é um monólito Laravel com rotas HTTP e serviços de domínio em `app/Services`; o adaptador de dados e agregador de candles ficam isolados da interface. O cliente web não recebe credenciais de provedores. Na homologação, o Nginx protege o site e as APIs com autenticação HTTP; HTTPS é fornecido por Cloudflare. A implantação ocorre no VPS Hostinger compartilhado com Fokus Cloud, sob `trader.fokuscloud.com.br`.

## Regras para integração de dados

1. Não exibir preço, candle, ativo como negociável nem estado de mercado aberto sem origem e horário de atualização verificáveis.
2. Expor claramente desconexão, atraso ou cobertura insuficiente. A interface identifica a origem IEX e deixa visíveis os estados sem dados.
3. Confirmar termos/licença aplicáveis ao Alpaca Basic IEX para exibição, processamento e armazenamento. Não chamar o feed de consolidado e não ativar fallback sem validar a outra fonte.
4. USD/BRL usa taxa de referência diária Frankfurter baseada no BCE. Consultar a cada três horas, mostrar a data efetiva e avisar que pode haver atraso de um dia útil. Bloquear simulação em USD quando a cotação estiver ausente ou tiver mais de 96 horas; registrar taxa, fonte e data efetiva congeladas no trade.
5. Calcular velas e indicadores com timestamps em UTC, apresentando sessões no fuso `America/New_York`.

`App\\Services\\MarketData\\AlpacaMarketDataClient` usa autenticação server-side, força `feed=iex`, lê candles de 1 minuto em páginas e obtém últimas negociações para lotes de até 30 símbolos. Credenciais ficam em `APCA_API_KEY_ID` e `APCA_API_SECRET_KEY`; não devem ser passadas ao navegador. REST e WebSocket foram validados com credenciais reais; ver [alpaca-poc.md](alpaca-poc.md). A interface verifica a idade do último trade e identifica a origem IEX.

O worker `npm run market:stream:alpaca -- AAPL,MSFT` mantém o WebSocket IEX no servidor e grava o último estado em `storage/app/private/alpaca-iex-stream.json`. A rota de negociações lê primeiro esse estado e usa REST quando o worker não está conectado. Rotas limitadas por taxa estão disponíveis em `/api/market/iex/trades` e `/api/market/iex/bars`; ambas respondem somente a dados IEX. No VPS, o worker está ativo como serviço systemd e as páginas e APIs estão atrás de autenticação HTTP no Nginx.

O estado de NYSE/Nasdaq vem do endpoint autenticado Alpaca Trading API `/v2/clock`, servido pela rota `/api/market/sessions` e consultado a cada minuto. O calendário `/v2/calendar` fornece abertura e fechamento regular por data, incluindo feriados e pregões curtos, e é usado para filtrar candles. Se a fonte falhar, a UI exibe estado indisponível em vez de inferir. A resposta de clock não distingue pré/pós-mercado; quando o pregão regular está fechado, a UI deixa explícito que não confirmou esses estados.

O catálogo de ações usa `/v2/assets` filtrado por listagem ativa NYSE/Nasdaq e `/stocks/bars` de um dia com `feed=iex`. O comando `php artisan market:catalog:refresh` inclui todos os símbolos que passam pela classificação de ações ordinárias/ADR, têm dados na última sessão concluída e cobertura de pelo menos 80% das sessões concluídas nos últimos 30 dias; ordena os elegíveis por volume IEX médio, sem truncar a lista. O arquivo fica em `storage/app/private/market-catalog.json`; o timer systemd `fokus-market-catalog.timer` refaz a seleção a cada três horas. A execução de 2026-12-23 retornou 150 símbolos NYSE e 2.642 Nasdaq, com 22 sessões completas e cobertura mínima de 18. A auditoria dos nomes incluídos confirmou que todos os 2.792 correspondem aos descritores aceitos; isso não comprova ausência de falsos negativos entre ativos excluídos nem substitui revisão dos termos do provedor.

As preferências locais `fokus-trader-*` sincronizam em `/api/trader/state` e são armazenadas em `storage/app/private/trader-state.json`; inclui saldo demo, operações, notificações, estratégias, sinais, favoritos e layouts. Um lock de arquivo serializa leitura e gravação e `updatedAt` funciona como versão otimista; alterações feitas por outra sessão causam HTTP 409 e aviso de recarga, em vez de sobrescrever silenciosamente o estado atual. O cliente hidrata o estado ao iniciar e consulta alterações remotas a cada 30 segundos. `/api/trader/client-errors` aceita somente código técnico e componente, remove entradas com mais de 30 dias e não recebe texto de operação nem dados pessoais.

O adaptador anterior `App\\Services\\MarketData\\FinnhubClient` fica disponível apenas para referência de POC; a conta testada não teve acesso a candles e Finnhub não é a fonte ativa. Consulte [finnhub-poc.md](finnhub-poc.md) e [data-provider-options.md](data-provider-options.md).

## Agregação de candles

`App\\MarketData\\CandleAggregator` recebe candles-base de um minuto e a abertura da sessão da bolsa. Os intervalos de 2, 5 e 15 minutos são alinhados a essa abertura, e não ao relógio local do servidor. A agregação preserva open do primeiro candle, high/low extremos, close do último e soma de volume. Grupos incompletos são omitidos para manter lacunas visíveis, sem preencher preços artificiais. O endpoint consulta até 30 dias de candles IEX e acrescenta uma vela em formação separada, agregada dos trades atuais apenas quando a sequência desde o início do grupo é completa. A UI atualiza o gráfico periodicamente, distingue a vela corrente, mostra contagem regressiva e emite `fokus:candle-closed` apenas quando a série confirma seu fechamento.

## Segurança e configuração

A conta pessoal usa o guard de sessão do Laravel. O primeiro cadastro é permitido uma única vez; a verificação por e-mail é obrigatória para abrir a aplicação e as APIs. Recuperação de senha usa o broker nativo, sem registrar tokens ou senhas. Senhas exigem no mínimo 12 caracteres, letras maiúsculas/minúsculas e número; falhas de autenticação são limitadas a cinco por 15 minutos. Sessões usam a tabela `sessions`, expiram após 24 horas sem atividade e são limitadas a duas por conta; a página da conta permite encerrar cada sessão remota.

Chaves de provedores devem ficar em variáveis de ambiente no servidor e nunca no bundle do navegador. O `.env` não deve ser versionado. O deploy deve usar HTTPS e sessão segura. Como a fase 1 ainda não usa banco relacional para o estado demo, os arquivos devem permanecer fora da raiz pública, com permissões restritas ao usuário da aplicação e escrita atômica. SQLite guarda somente a conta, tokens de recuperação e sessões em `storage/app/private/trader.sqlite` nessa fase.

## Pendências de produto e operação

- A POC da conta Finnhub está registrada em [finnhub-poc.md](finnhub-poc.md); candles receberam HTTP 403 e a última cotação disponível no pré-mercado era do fechamento anterior.
- Confirmar termos/licença aplicáveis ao Alpaca IEX para exibição, processamento e armazenamento. A conexão está validada; Alpaca Basic é IEX em tempo real, não cobertura consolidada das bolsas.
- Revisar possíveis falsos negativos e classificações não convencionais no catálogo; os 2.792 símbolos publicados passaram pela regra de nome, mas isso não confirma os ativos excluídos.
- `localStorage` é cache no navegador; o estado sincroniza com armazenamento privado no VPS.
- Inventário de CPU/RAM/disco do VPS.
- Revisar economicamente a simulação demo antes de qualquer uso externo; atualmente usa durações de 1/2/5/15 minutos e nunca liquida com cotação IEX anterior ao vencimento.

Consulte [phase-1-specification.md](phase-1-specification.md) para o escopo funcional consolidado e as decisões atuais.
