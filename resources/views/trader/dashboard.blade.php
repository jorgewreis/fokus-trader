@extends('layouts.trader', ['title' => 'Mercados'])

@section('content')
<div class="app-shell" data-app-shell>
    <aside class="sidebar" id="primary-navigation" aria-label="Navegação principal">
        <a class="brand" href="#mercados" data-nav-link="mercados" aria-label="Fokus Trader, mercados">
            <span class="brand-mark" aria-hidden="true"><span></span><span></span><span></span></span>
            <span class="brand-name">fokus<span>trader</span></span>
        </a>

        <div class="sidebar-section-label">Plataforma</div>
        <nav class="primary-nav">
            <a class="nav-link is-active" href="#mercados" data-nav-link="mercados" aria-current="page">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5h7v6H4zM14 5.5h6v3h-6zM14 11.5h6v7h-6zM4 14.5h7v4H4z"/></svg><span>Mercados</span>
            </a>
            <a class="nav-link" href="#graficos" data-nav-link="graficos">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19.5h16M5.5 16V8m4 8V4.5m4 11.5v-5m4 5V6"/></svg><span>Gráficos</span>
            </a>
            <a class="nav-link" href="#estrategias" data-nav-link="estrategias">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 6h5m4 0h5M7.5 6v5.5m9-5.5v5.5M5 18h5m4 0h5m-7-6.5h4m-2-2v4"/></svg><span>Estratégias</span>
            </a>
            <a class="nav-link" href="#sinais" data-nav-link="sinais">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5 14.2 9l5.8 2.8-5.8 2.2L12 20.5l-2.2-6.5L4 11.8 9.8 9 12 3.5Z"/></svg><span>Sinais</span>
            </a>
            <a class="nav-link" href="#historico" data-nav-link="historico">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3L4.5 9m0-4.5V9h4.5M12 8v4.5l3 1.8"/></svg><span>Histórico</span>
            </a>
        </nav>

        <div class="sidebar-bottom">
            <a class="nav-link" href="#configuracoes" data-nav-link="configuracoes">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z"/><path d="m19 13.6 1.1.9-1.2 2.1-1.4-.5a7.9 7.9 0 0 1-1.6.9l-.3 1.5h-2.5l-.4-1.5a7.9 7.9 0 0 1-1.6-.9l-1.4.5-1.2-2.1 1.1-.9a6 6 0 0 1 0-1.8l-1.1-.9 1.2-2.1 1.4.5a7.9 7.9 0 0 1 1.6-.9l.4-1.5h2.5l.3 1.5a7.9 7.9 0 0 1 1.6.9l1.4-.5 1.2 2.1-1.1.9a6 6 0 0 1 0 1.8Z"/></svg><span>Configurações</span>
            </a>
            <div class="account-mini">
                <span class="account-avatar" aria-hidden="true">F</span>
                <span class="account-copy"><strong>Conta pessoal</strong><small>Modo simulação</small></span>
                <span class="account-menu-dot" aria-hidden="true">···</span>
            </div>
        </div>
    </aside>

    <div class="mobile-scrim" data-mobile-close></div>

    <div class="workspace">
        <header class="topbar">
            <div class="topbar-left">
                <button class="icon-button mobile-menu-button" type="button" aria-label="Abrir menu" aria-controls="primary-navigation" aria-expanded="false" data-mobile-menu>
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6.5h16M4 12h16M4 17.5h16"/></svg>
                </button>
                <div><p class="topbar-overline">Fokus Trader</p><h1 data-page-title>Mercados</h1></div>
            </div>
            <div class="topbar-right">
                <div class="market-clock" role="status" aria-live="polite"><span class="clock-indicator" data-market-indicator></span><span class="market-clock-copy"><span>NYSE · Nasdaq</span><strong data-market-clock>--:-- ET</strong><small data-market-session>Confirmando mercado…</small></span></div>
                <div class="balance-widget"><span>Saldo demo</span><strong>R$ 10.000,00</strong></div>
                <div class="mode-button" aria-label="Modo de simulação ativo"><span class="mode-icon" aria-hidden="true">◉</span><span>Simulação</span></div>
            </div>
        </header>

        <main class="content-area">
            <section class="page-panel is-visible" id="panel-mercados" data-panel="mercados" aria-labelledby="market-heading">
                <div class="welcome-row">
                    <div><h2 id="market-heading">Visão de mercado</h2><p>NYSE e Nasdaq · <span data-market-summary>Confirmando horário de negociação…</span></p></div>
                    <div class="connection-state" role="status" aria-live="polite"><span class="connection-dot" data-provider-dot></span><span data-provider-status>Alpaca IEX conectando</span></div>
                </div>

                <div class="market-layout">
                    <div class="primary-column">
                        <section class="chart-panel" aria-labelledby="chart-heading">
                            <div class="chart-panel-header">
                                <div class="chart-title-group">
                                    <div class="asset-symbol-placeholder" data-chart-symbol aria-hidden="true">AAPL</div>
                                    <div><h3 id="chart-heading"><span data-chart-title-symbol>AAPL</span> <span class="market-source-badge">IEX</span></h3><p data-chart-name>Ação selecionada · cotações da IEX</p></div>
                                    <div class="chart-live-quote" aria-live="polite"><strong data-live-price>—</strong><span data-live-state>Aguardando negociação</span></div>
                                </div>
                            </div>
                            <div class="chart-toolbar" aria-label="Intervalo das velas">
                                <div class="interval-control" role="group" aria-label="Intervalo">
                                    <button type="button" class="interval-button is-selected" aria-pressed="true" data-interval="1">1 min</button>
                                    <button type="button" class="interval-button" aria-pressed="false" data-interval="2">2 min</button>
                                    <button type="button" class="interval-button" aria-pressed="false" data-interval="5">5 min</button>
                                    <button type="button" class="interval-button" aria-pressed="false" data-interval="15">15 min</button>
                                </div>
                                <div class="chart-actions" aria-label="Controles do gráfico">
                                    <button type="button" class="chart-action" data-chart-undo disabled>Desfazer</button>
                                    <button type="button" class="chart-action" data-chart-reset>Restaurar padrão</button>
                                </div>
                                <span class="chart-session">Arraste/deslize para navegar · roda/pinça para zoom</span>
                            </div>
                            <div class="chart-canvas" aria-label="Gráfico de candles AAPL com dados IEX">
                                <div class="chart-grid" aria-hidden="true"></div>
                                <canvas class="chart-plot" data-chart-canvas hidden aria-label="Candles do ativo selecionado, origem IEX"></canvas>
                                <div class="chart-empty-state" data-chart-empty-state>
                                    <span class="chart-empty-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 19V9m5 10V5m5 14v-7m5 7V7M3 19.5h18"/></svg></span>
                                    <strong data-chart-message>Aguardando candles IEX</strong>
                                    <p>O gráfico usa candles reais da Alpaca Basic. Arraste para navegar pelo histórico e use roda ou pinça para ajustar o zoom.</p>
                                    <span class="chart-timezone">Horários exibidos no fuso da bolsa</span>
                                </div>
                            </div>
                            <div class="chart-panel-footer"><span><span class="footer-dot" data-chart-footer-dot></span><span data-chart-footer-state>Aguardando worker IEX</span></span><span data-chart-updated>Histórico IEX de até 30 dias</span><span data-chart-countdown aria-live="off"></span></div>
                        </section>

                        <section class="analysis-panel" aria-labelledby="indicators-heading">
                            <div class="section-heading-row"><div><h3 id="indicators-heading">Indicadores técnicos</h3><p>Valores e sinais calculados com candles fechados</p></div><span class="analysis-source">IEX · <span data-indicator-symbol>AAPL</span></span></div>
                            <div class="indicator-settings" aria-label="Configuração de indicadores">
                                <label><input type="checkbox" data-indicator="sma" checked> Média móvel <input type="number" min="2" max="200" value="20" data-indicator-period="sma" aria-label="Período da média móvel"></label>
                                <label><input type="checkbox" data-indicator="rsi" checked> RSI <input type="number" min="2" max="100" value="14" data-indicator-period="rsi" aria-label="Período do RSI"></label>
                                <label><input type="checkbox" data-indicator="macd" checked> MACD <input type="number" min="2" max="50" value="12" data-indicator-period="macdFast" aria-label="Período rápido do MACD"><input type="number" min="5" max="100" value="26" data-indicator-period="macdSlow" aria-label="Período lento do MACD"><input type="number" min="2" max="50" value="9" data-indicator-period="macdSignal" aria-label="Período de sinal do MACD"></label>
                                <label><input type="checkbox" data-indicator="bollinger" checked> Bollinger <input type="number" min="5" max="100" value="20" data-indicator-period="bollinger" aria-label="Período das Bandas de Bollinger"></label>
                            </div>
                            <div class="indicator-plots"><div><strong>RSI</strong><canvas data-rsi-canvas aria-label="Painel do indicador RSI"></canvas><span data-rsi-value>—</span></div><div><strong>MACD</strong><canvas data-macd-canvas aria-label="Painel do indicador MACD"></canvas><span data-macd-value>—</span></div></div>
                        </section>

                        <section class="strategies-panel" aria-labelledby="strategies-heading">
                            <div class="section-heading-row">
                                <div><h3 id="strategies-heading">Estratégias</h3><p>Regras configuradas para o modo simulação</p></div>
                                <a href="#estrategias" class="text-link" data-nav-link="estrategias">Ver estratégias <span aria-hidden="true">→</span></a>
                            </div>
                            <div class="strategy-empty-row">
                                <div class="strategy-mark" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 6h5m4 0h5M7.5 6v5.5m9-5.5v5.5M5 18h5m4 0h5m-7-6.5h4m-2-2v4"/></svg></div>
                                <div class="strategy-empty-copy"><strong>Nenhuma estratégia configurada</strong><span>Estratégias e backtests serão habilitados após a conexão dos dados.</span></div>
                                <button class="subtle-button" type="button" data-nav-link="estrategias">Abrir estratégias</button>
                            </div>
                        </section>
                    </div>

                    <aside class="assets-panel" aria-labelledby="assets-heading">
                        <div class="assets-panel-header"><div><h3 id="assets-heading">Ações acompanhadas</h3><p>NYSE e Nasdaq · origem Alpaca IEX</p></div></div>
                        <div class="market-list-tools">
                            <label class="market-search"><span class="sr-only">Buscar ativo em NYSE e Nasdaq</span><input type="search" data-market-search placeholder="Buscar em NYSE e Nasdaq" autocomplete="off"></label>
                            <div class="market-filter-row">
                                <button class="market-favorites-toggle" type="button" data-favorites-only aria-pressed="false">☆ Favoritos</button>
                                <label class="market-status-filter"><span class="sr-only">Filtrar por status do mercado</span><select data-market-status-filter><option value="all">Todos os status</option><option value="open">Abertos</option><option value="closed">Fechados</option></select></label>
                            </div>
                            <p class="favorites-notice" data-favorites-notice role="status" aria-live="polite" hidden><span data-favorites-notice-text></span><button type="button" data-dismiss-favorites-notice aria-label="Dispensar aviso">×</button></p>
                        </div>
                        <div class="exchange-tabs" role="tablist" aria-label="Bolsa de valores">
                            <button class="exchange-tab is-selected" type="button" role="tab" aria-selected="true" data-exchange="NYSE">NYSE</button>
                            <button class="exchange-tab" type="button" role="tab" aria-selected="false" data-exchange="NASDAQ">Nasdaq</button>
                        </div>
                        <div class="asset-list" data-assets-list role="tabpanel" aria-live="polite">
                            <div class="asset-list-empty"><span class="empty-orbit" aria-hidden="true"><span></span></span><strong>Carregando catálogo IEX</strong><p>Buscando ações elegíveis pelo volume médio do pregão regular.</p></div>
                        </div>
                        <div class="assets-panel-footer"><span class="refresh-mark" aria-hidden="true">↻</span><span data-catalog-updated>Catálogo IEX · revisão a cada 3 horas</span></div>
                    </aside>
                </div>
            </section>

            <section class="page-panel secondary-panel" id="panel-graficos" data-panel="graficos" aria-labelledby="graphics-heading" hidden>
                <div class="secondary-panel-content"><span class="secondary-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 19.5h16M5.5 16V8m4 8V4.5m4 11.5v-5m4 5V6"/></svg></span><h2 id="graphics-heading">Gráficos</h2><p>Dados da Alpaca Basic são recebidos via feed IEX e exibidos com idade e origem identificadas.</p><a href="#mercados" class="text-link" data-nav-link="mercados">Voltar para mercados <span aria-hidden="true">→</span></a></div>
            </section>

            <section class="page-panel secondary-panel" id="panel-estrategias" data-panel="estrategias" aria-labelledby="strategies-page-heading" hidden>
                <div class="secondary-panel-content"><span class="secondary-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 6h5m4 0h5M7.5 6v5.5m9-5.5v5.5M5 18h5m4 0h5m-7-6.5h4m-2-2v4"/></svg></span><h2 id="strategies-page-heading">Estratégias</h2><p>Estratégias prontas, editor visual e backtest entram depois da integração de dados.</p><span class="secondary-note">Nenhuma estratégia foi adicionada.</span></div>
            </section>

            <section class="page-panel secondary-panel" id="panel-sinais" data-panel="sinais" aria-labelledby="signals-heading" hidden>
                <div class="signals-page"><div class="section-heading-row"><div><span class="secondary-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 3.5 14.2 9l5.8 2.8-5.8 2.2-5.8 6.5-2.2-6.5L4 11.8 9.8 9 12 3.5Z"/></svg></span><h2 id="signals-heading">Sinais explicáveis</h2><p>Candles fechados · 50% das condições + 50% da taxa histórica em 5 candles · sem recomendação de investimento.</p></div><div class="signal-filters"><label>Ativo <select data-signal-symbol><option value="all">Todos os ativos</option></select></label><label>Período <select data-signal-period><option value="1">Últimas 24 horas</option><option value="7">Últimos 7 dias</option><option value="30" selected>Últimos 30 dias</option></select></label></div></div><div class="signal-list" data-signal-list aria-live="polite"><p class="signal-empty">Aguardando padrões confirmados em candles fechados.</p></div></div>
            </section>

            <section class="page-panel secondary-panel" id="panel-historico" data-panel="historico" aria-labelledby="history-heading" hidden>
                <div class="secondary-panel-content"><span class="secondary-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3L4.5 9m0-4.5V9h4.5M12 8v4.5l3 1.8"/></svg></span><h2 id="history-heading">Histórico</h2><p>Operações e sinais serão registrados aqui quando o modo simulação estiver ativo.</p><span class="secondary-note">Nenhum registro disponível.</span></div>
            </section>

            <section class="page-panel secondary-panel" id="panel-configuracoes" data-panel="configuracoes" aria-labelledby="settings-heading" hidden>
                <div class="secondary-panel-content settings-content"><span class="secondary-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z"/><path d="m19 13.6 1.1.9-1.2 2.1-1.4-.5a7.9 7.9 0 0 1-1.6.9l-.3 1.5h-2.5l-.4-1.5a7.9 7.9 0 0 1-1.6-.9l-1.4.5-1.2-2.1 1.1-.9a6 6 0 0 1 0-1.8l-1.1-.9 1.2-2.1 1.4.5a7.9 7.9 0 0 1 1.6-.9l.4-1.5h2.5l.3 1.5a7.9 7.9 0 0 1 1.6.9l1.4-.5 1.2 2.1-1.1.9a6 6 0 0 1 0 1.8Z"/></svg></span><h2 id="settings-heading">Configurações</h2><p>Preferências da conta e do modo simulação.</p><div class="settings-summary"><div><span>Saldo demo inicial</span><strong>R$ 10.000,00</strong></div><div><span>Mercados da fase 1</span><strong>NYSE e Nasdaq</strong></div><div><span>Conversão USD/BRL</span><strong class="pending-value">Fonte a validar</strong></div></div></div>
            </section>
        </main>
    </div>
</div>
@endsection
