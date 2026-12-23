const shell = document.querySelector('[data-app-shell]');

const pageNames = {
    mercados: 'Mercados',
    graficos: 'Gráficos',
    estrategias: 'Estratégias',
    sinais: 'Sinais',
    historico: 'Histórico',
    configuracoes: 'Configurações',
};

function showPanel(name) {
    if (!pageNames[name]) return;

    document.querySelectorAll('[data-panel]').forEach((panel) => {
        panel.hidden = panel.dataset.panel !== name;
    });
    document.querySelectorAll('.nav-link[data-nav-link]').forEach((link) => {
        const active = link.dataset.navLink === name;
        link.classList.toggle('is-active', active);
        if (active) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
    });

    const title = document.querySelector('[data-page-title]');
    if (title) title.textContent = pageNames[name];
    shell?.classList.remove('is-menu-open');
    document.querySelector('[data-mobile-menu]')?.setAttribute('aria-expanded', 'false');
}

document.querySelectorAll('[data-nav-link]').forEach((link) => {
    link.addEventListener('click', (event) => {
        const name = link.dataset.navLink;
        if (!pageNames[name]) return;
        event.preventDefault();
        history.replaceState(null, '', `#${name}`);
        showPanel(name);
    });
});

document.querySelectorAll('[data-interval]').forEach((button) => {
    button.addEventListener('click', () => {
        document.querySelectorAll('[data-interval]').forEach((item) => {
            const selected = item === button;
            item.classList.toggle('is-selected', selected);
            item.setAttribute('aria-pressed', String(selected));
        });
    });
});

document.querySelectorAll('[data-exchange]').forEach((button) => {
    button.addEventListener('click', () => {
        document.querySelectorAll('[data-exchange]').forEach((item) => {
            const selected = item === button;
            item.classList.toggle('is-selected', selected);
            item.setAttribute('aria-selected', String(selected));
        });
        selectedExchange = button.dataset.exchange;
        marketListLimit = 100;
        renderMarketCatalog();
        scheduleVisibleMarketPriceRefresh();
    });
});

const menuButton = document.querySelector('[data-mobile-menu]');
menuButton?.addEventListener('click', () => {
    const isOpen = shell?.classList.toggle('is-menu-open') ?? false;
    menuButton.setAttribute('aria-expanded', String(isOpen));
});
document.querySelector('[data-mobile-close]')?.addEventListener('click', () => showPanel('mercados'));

const clock = document.querySelector('[data-market-clock]');
const sessionLabel = document.querySelector('[data-market-session]');
const sessionSummary = document.querySelector('[data-market-summary]');
const marketIndicator = document.querySelector('[data-market-indicator]');
let marketSessionByExchange = {};
let marketSessionDetails = {};
function updateMarketClock() {
    if (!clock) return;
    clock.textContent = `${new Intl.DateTimeFormat('pt-BR', {
        timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit', hour12: false,
    }).format(new Date())} ET`;
}
updateMarketClock();
window.setInterval(updateMarketClock, 30_000);

function formatMarketTime(value) {
    return new Intl.DateTimeFormat('pt-BR', {
        timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit', hour12: false,
    }).format(new Date(value));
}

async function loadMarketSession() {
    try {
        const response = await fetch('/api/market/sessions', { headers: { Accept: 'application/json' } });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const payload = await response.json();
        const nyse = payload.exchanges?.NYSE;
        const nasdaq = payload.exchanges?.Nasdaq;
        if (!nyse || !nasdaq || nyse.status !== nasdaq.status || !['open', 'closed'].includes(nyse.status)) {
            throw new Error('Market session unavailable');
        }

        const isOpen = nyse.status === 'open';
        marketSessionByExchange = { NYSE: nyse.status, NASDAQ: payload.exchanges?.Nasdaq?.status };
        marketSessionDetails = { NYSE: nyse, NASDAQ: payload.exchanges?.Nasdaq };
        const nextEvent = isOpen ? nyse.nextClose : nyse.nextOpen;
        const eventLabel = isOpen ? 'fecha' : 'abre';
        const sessionText = nextEvent
            ? `${isOpen ? 'Pregão regular aberto' : 'Fora do pregão regular · pré/pós não confirmados'} · ${eventLabel} às ${formatMarketTime(nextEvent)} ET`
            : (isOpen ? 'Pregão regular aberto' : 'Fora do pregão regular · pré/pós não confirmados');

        if (sessionLabel) sessionLabel.textContent = sessionText;
        if (sessionSummary) sessionSummary.textContent = sessionText;
        if (!isOpen) loadBars();
        marketIndicator?.classList.toggle('is-open', isOpen);
        marketIndicator?.classList.toggle('is-closed', !isOpen);
        renderMarketCatalog();
    } catch {
        marketSessionByExchange = {};
        marketSessionDetails = {};
        if (sessionLabel) sessionLabel.textContent = 'Status de mercado indisponível';
        if (sessionSummary) sessionSummary.textContent = 'Status de mercado indisponível';
        marketIndicator?.classList.remove('is-open', 'is-closed');
        renderMarketCatalog();
    }
}
loadMarketSession();
window.setInterval(loadMarketSession, 60_000);

const chartCanvas = document.querySelector('[data-chart-canvas]');
const chartEmptyState = document.querySelector('[data-chart-empty-state]');
const chartMessage = document.querySelector('[data-chart-message]');
let selectedSymbol = document.querySelector('[data-chart-symbol]')?.textContent.trim() || 'AAPL';
let selectedExchange = 'NYSE';
let marketCatalog = null;
const favoriteStorageKey = 'fokus-trader-market-favorites-v1';
let favoriteSymbols = [];
try {
    const storedFavorites = JSON.parse(localStorage.getItem(favoriteStorageKey) || '[]');
    if (Array.isArray(storedFavorites)) favoriteSymbols = storedFavorites.filter((symbol) => typeof symbol === 'string').slice(0, 10);
} catch {
    favoriteSymbols = [];
}
let favoritesOnly = false;
let marketListLimit = 100;
const liveMarketTrades = new Map();
let marketQuoteRefreshTimer = null;
let lastMarketQuoteRefreshAt = 0;
const chartRegion = document.querySelector('.chart-canvas');
let marketBars = [];
let formingBar = null;
let selectedInterval = 1;
let barsRequestId = 0;
const favoriteMetaStorageKey = 'fokus-trader-market-favorite-details-v1';
const removedFavoriteNoticeKey = 'fokus-trader-removed-favorite-notice-v1';
let favoriteDetails = {};
try {
    favoriteDetails = JSON.parse(localStorage.getItem(favoriteMetaStorageKey) || '{}') || {};
} catch {
    favoriteDetails = {};
}
function showRemovedFavoritesNotice(symbols) {
    if (!symbols.length) return;
    const notice = `O provedor retirou ${symbols.join(', ')}; esses favoritos foram removidos.`;
    try { localStorage.setItem(removedFavoriteNoticeKey, notice); } catch { /* Browser storage can be disabled. */ }
    const panel = document.querySelector('[data-favorites-notice]');
    const text = document.querySelector('[data-favorites-notice-text]');
    if (panel && text) {
        text.textContent = notice;
        panel.hidden = false;
    }
}
try {
    const savedRemovedFavoriteNotice = localStorage.getItem(removedFavoriteNoticeKey);
    if (savedRemovedFavoriteNotice) {
        const panel = document.querySelector('[data-favorites-notice]');
        const text = document.querySelector('[data-favorites-notice-text]');
        if (panel && text) {
            text.textContent = savedRemovedFavoriteNotice;
            panel.hidden = false;
        }
    }
} catch {
    // Browser storage may be disabled.
}

function formatET(value, options = { hour: '2-digit', minute: '2-digit', hour12: false }) {
    return new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/New_York', ...options }).format(new Date(value));
}

function renderCandles() {
    if (!chartCanvas || (!marketBars.length && !formingBar) || !chartRegion) return;

    const bounds = chartRegion.getBoundingClientRect();
    const width = Math.max(1, bounds.width);
    const height = Math.max(1, bounds.height);
    const ratio = window.devicePixelRatio || 1;
    chartCanvas.width = Math.round(width * ratio);
    chartCanvas.height = Math.round(height * ratio);
    chartCanvas.style.width = `${width}px`;
    chartCanvas.style.height = `${height}px`;

    const context = chartCanvas.getContext('2d');
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);

    const completeBars = formingBar
        ? marketBars.filter((bar) => new Date(bar.time).getTime() !== new Date(formingBar.time).getTime())
        : marketBars;
    const visible = [...completeBars, ...(formingBar ? [formingBar] : [])].slice(-150);
    const top = 24;
    const bottom = height - 28;
    const right = width - 49;
    const left = 12;
    const plotHeight = bottom - top;
    const min = Math.min(...visible.map((bar) => bar.low));
    const max = Math.max(...visible.map((bar) => bar.high));
    const range = Math.max(max - min, Math.abs(max) * 0.0001, 0.01);
    const y = (price) => top + ((max - price) / range) * plotHeight;
    const slotWidth = (right - left) / visible.length;
    const bodyWidth = Math.max(2, Math.min(9, slotWidth * 0.68));

    context.font = '10px Inter, system-ui, sans-serif';
    context.textAlign = 'left';
    context.fillStyle = '#6f7c88';
    const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 });
    for (let index = 0; index < 5; index++) {
        const price = max - (range * index) / 4;
        const lineY = top + (plotHeight * index) / 4;
        context.fillText(currency.format(price), right + 7, lineY + 3);
    }

    visible.forEach((bar, index) => {
        const centerX = left + (index + 0.5) * slotWidth;
        const isUp = bar.close >= bar.open;
        const color = isUp ? '#71d9a9' : '#ef7982';
        const bodyTop = Math.min(y(bar.open), y(bar.close));
        const bodyHeight = Math.max(1.4, Math.abs(y(bar.close) - y(bar.open)));

        context.strokeStyle = color;
        context.lineWidth = 1;
        context.beginPath();
        context.moveTo(centerX, y(bar.high));
        context.lineTo(centerX, y(bar.low));
        context.stroke();
        context.fillStyle = color;
        context.fillRect(centerX - bodyWidth / 2, bodyTop, bodyWidth, bodyHeight);
        if (bar.forming) {
            context.strokeStyle = '#e7bd68';
            context.setLineDash([2, 2]);
            context.strokeRect(centerX - bodyWidth / 2 - 2, bodyTop - 2, bodyWidth + 4, bodyHeight + 4);
            context.setLineDash([]);
        }
    });

    context.fillStyle = '#6f7c88';
    context.textAlign = 'center';
    for (let index = 0; index < 4; index++) {
        const barIndex = Math.floor((visible.length - 1) * index / 3);
        context.fillText(formatET(visible[barIndex].time), left + (barIndex + 0.5) * slotWidth, height - 9);
    }
}

async function loadBars() {
    if (!chartCanvas || !chartEmptyState) return;

    const requestId = ++barsRequestId;
    const hasPreviousChart = marketBars.length > 0 || Boolean(formingBar);
    if (!hasPreviousChart) {
        chartCanvas.hidden = true;
        chartEmptyState.hidden = false;
        if (chartMessage) chartMessage.textContent = 'Carregando histórico IEX de até 30 dias';
    }

    const to = new Date();
    const from = new Date(to.getTime() - 30 * 24 * 60 * 60 * 1000);
    const query = new URLSearchParams({
        symbol: selectedSymbol,
        interval: String(selectedInterval),
        from: from.toISOString(),
        to: to.toISOString(),
    });

    try {
        const response = await fetch(`/api/market/iex/bars?${query}`, { headers: { Accept: 'application/json' } });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const payload = await response.json();
        if (requestId !== barsRequestId) return;
        if (payload.source !== 'IEX') throw new Error('Unverified market data source');
        marketBars = Array.isArray(payload.bars) ? payload.bars : [];
        const previousFormingBar = formingBar;
        const activeExchange = selectedExchange === 'Nasdaq' ? 'Nasdaq' : selectedExchange;
        const sessionIsOpen = marketSessionByExchange[activeExchange] === 'open';
        const candidate = payload.formingBar;
        formingBar = sessionIsOpen && candidate?.source === 'IEX' && candidate?.forming && !candidate?.stale
            && Number.isFinite(Date.parse(candidate.time)) && Number.isFinite(Number(candidate.close))
            ? { ...candidate, open: Number(candidate.open), high: Number(candidate.high), low: Number(candidate.low), close: Number(candidate.close), volume: Number(candidate.volume) }
            : null;
        if (previousFormingBar) {
            const closedBar = marketBars.find((bar) => new Date(bar.time).getTime() === new Date(previousFormingBar.time).getTime());
            if (closedBar) {
                window.dispatchEvent(new CustomEvent('fokus:candle-closed', {
                    detail: { ...closedBar, forming: false, source: 'IEX', closedAt: new Date().toISOString() },
                }));
            }
        }
        if (!marketBars.length && !formingBar) {
            chartCanvas.hidden = true;
            chartEmptyState.hidden = false;
            if (chartMessage) chartMessage.textContent = 'Nenhum candle IEX disponível nesta janela';
            return;
        }

        chartCanvas.hidden = false;
        chartEmptyState.hidden = true;
        const footer = document.querySelector('[data-chart-footer-state]');
        const updated = document.querySelector('[data-chart-updated]');
        if (footer) footer.textContent = `${marketBars.length + Number(Boolean(formingBar))} candles · origem IEX${formingBar ? ' · vela em formação' : ''}`;
        document.querySelector('[data-chart-footer-dot]')?.classList.toggle('is-live', Boolean(formingBar));
        const latestVisibleTime = formingBar?.time ?? marketBars[marketBars.length - 1]?.time;
        if (updated && latestVisibleTime) updated.textContent = `Última vela ${formatET(latestVisibleTime)} ET`;
        renderCandles();
    } catch {
        if (requestId !== barsRequestId) return;
        formingBar = null;
        if (marketBars.length) {
            chartCanvas.hidden = false;
            chartEmptyState.hidden = true;
            renderCandles();
        } else {
            chartCanvas.hidden = true;
            chartEmptyState.hidden = false;
            if (chartMessage) chartMessage.textContent = 'Dados IEX indisponíveis no momento';
        }
        const footer = document.querySelector('[data-chart-footer-state]');
        if (footer) footer.textContent = marketBars.length ? 'Candles anteriores · atualização IEX indisponível' : 'Falha ao carregar candles IEX';
        document.querySelector('[data-chart-footer-dot]')?.classList.remove('is-live');
    }
}

function updateChartCountdown() {
    const countdown = document.querySelector('[data-chart-countdown]');
    if (!countdown) return;
    if (!formingBar) {
        countdown.textContent = '';
        return;
    }
    const secondsRemaining = Math.max(0, Math.ceil((Date.parse(formingBar.time) + selectedInterval * 60_000 - Date.now()) / 1000));
    countdown.textContent = `Fecha em ${String(Math.floor(secondsRemaining / 60)).padStart(2, '0')}:${String(secondsRemaining % 60).padStart(2, '0')}`;
}

async function loadLatestTrade() {
    const price = document.querySelector('[data-live-price]');
    const state = document.querySelector('[data-live-state]');
    const status = document.querySelector('[data-provider-status]');
    const dot = document.querySelector('[data-provider-dot]');
    if (!price || !state) return;

    try {
        const query = new URLSearchParams({ symbols: selectedSymbol });
        const response = await fetch(`/api/market/iex/trades?${query}`, { headers: { Accept: 'application/json' } });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const payload = await response.json();
        const trade = payload.trades?.[selectedSymbol];
        const streamStatus = payload.streamStatus;

        if (status) {
            if (trade?.stale) status.textContent = 'Alpaca IEX · dados atrasados';
            else if (trade?.transport === 'websocket') status.textContent = 'Alpaca IEX conectado';
            else if (['connecting', 'subscribing', 'reconnecting'].includes(streamStatus)) status.textContent = 'Alpaca IEX reconectando · REST';
            else if (streamStatus === 'unavailable' || streamStatus === 'stopped') status.textContent = 'Alpaca IEX indisponível · REST';
            else if (trade?.transport === 'rest') status.textContent = 'Alpaca IEX · REST';
            else if (streamStatus === 'connected') status.textContent = 'Alpaca IEX conectado';
            else status.textContent = 'Alpaca IEX indisponível';
        }
        dot?.classList.toggle('is-live', Boolean(trade && !trade.stale));

        if (!trade || trade.stale) {
            price.textContent = '—';
            state.textContent = trade ? `Sem atualização recente · último trade há ${trade.ageSeconds}s` : 'Aguardando negociação IEX';
            return;
        }

        price.textContent = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'USD' }).format(trade.price);
        state.textContent = `${trade.transport === 'rest' ? 'IEX · REST' : 'IEX · WebSocket'} · atualizado há ${trade.ageSeconds}s`;
    } catch {
        if (status) status.textContent = 'Alpaca IEX indisponível';
        dot?.classList.remove('is-live');
        price.textContent = '—';
        state.textContent = 'Aguardando conexão com IEX';
    }
}

function renderMarketCatalog() {
    const list = document.querySelector('[data-assets-list]');
    if (!list) return;

    const exchangeInstruments = marketCatalog?.exchanges?.[selectedExchange];
    list.replaceChildren();
    if (!marketCatalog?.exchanges) {
        const empty = document.createElement('div');
        empty.className = 'asset-list-empty';
        const title = document.createElement('strong');
        const message = document.createElement('p');
        title.textContent = marketCatalog ? `Nenhuma ação elegível na ${selectedExchange}` : 'Catálogo IEX indisponível';
        message.textContent = marketCatalog
            ? 'Nenhuma ação passou pelos critérios de cobertura e volume desta atualização.'
            : 'Não foi possível confirmar ações com cobertura IEX adequada. Tente novamente após a próxima atualização.';
        empty.append(title, message);
        list.append(empty);
        return;
    }

    const query = document.querySelector('[data-market-search]')?.value.trim().toLocaleLowerCase('pt-BR') || '';
    const statusFilter = document.querySelector('[data-market-status-filter]')?.value || 'all';
    const allInstruments = Object.values(marketCatalog.exchanges).flat();
    const catalogSymbols = new Set(allInstruments.map((instrument) => instrument.symbol));
    const providerSymbols = new Set(Array.isArray(marketCatalog.providerSymbols) ? marketCatalog.providerSymbols : []);
    const temporarilyUnavailableFavorites = favoriteSymbols
        .filter((symbol) => providerSymbols.has(symbol) && !catalogSymbols.has(symbol))
        .map((symbol) => ({ symbol, name: favoriteDetails[symbol]?.name || symbol, exchange: favoriteDetails[symbol]?.exchange || '', unavailable: true }));
    allInstruments.push(...temporarilyUnavailableFavorites);
    const instruments = query || favoritesOnly ? allInstruments : (Array.isArray(exchangeInstruments) ? exchangeInstruments : []);
    const visibleInstruments = instruments.filter((instrument) => {
        const matchesSearch = !query || (instrument.symbol + ' ' + instrument.name).toLocaleLowerCase('pt-BR').includes(query);
        const matchesStatus = statusFilter === 'all' || marketSessionByExchange[instrument.exchange] === statusFilter;
        return matchesSearch && matchesStatus && (!favoritesOnly || favoriteSymbols.includes(instrument.symbol));
    }).sort((left, right) => {
        const favoriteOrder = Number(favoriteSymbols.includes(right.symbol)) - Number(favoriteSymbols.includes(left.symbol));
        const openOrder = Number(marketSessionByExchange[right.exchange] === 'open') - Number(marketSessionByExchange[left.exchange] === 'open');
        const leftTrade = liveMarketTrades.get(left.symbol);
        const rightTrade = liveMarketTrades.get(right.symbol);
        const leftChange = leftTrade && !leftTrade.stale && left.lastClose ? ((leftTrade.price - left.lastClose) / left.lastClose) * 100 : (left.changePercent ?? -Infinity);
        const rightChange = rightTrade && !rightTrade.stale && right.lastClose ? ((rightTrade.price - right.lastClose) / right.lastClose) * 100 : (right.changePercent ?? -Infinity);
        return favoriteOrder || openOrder || rightChange - leftChange || (right.averageDailyVolume ?? 0) - (left.averageDailyVolume ?? 0);
    });

    visibleInstruments.slice(0, marketListLimit).forEach((instrument) => {
        const row = document.createElement('div');
        row.className = 'asset-row';
        row.dataset.marketFavorite = String(favoriteSymbols.includes(instrument.symbol));
        row.dataset.marketOpen = String(marketSessionByExchange[instrument.exchange] === 'open');
        if (instrument.symbol === selectedSymbol) row.classList.add('is-selected');
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'asset-select';
        button.dataset.assetSymbol = instrument.symbol;
        button.setAttribute('aria-pressed', String(instrument.symbol === selectedSymbol));
        button.disabled = Boolean(instrument.unavailable);

        const identity = document.createElement('span');
        identity.className = 'asset-row-identity';
        const symbol = document.createElement('strong');
        symbol.textContent = instrument.symbol;
        const name = document.createElement('small');
        name.textContent = instrument.name;
        identity.append(symbol, name);

        const quote = document.createElement('span');
        quote.className = 'asset-row-quote';
        const close = document.createElement('strong');
        close.dataset.marketPriceSymbol = instrument.symbol;
        const liveTrade = liveMarketTrades.get(instrument.symbol);
        close.textContent = instrument.unavailable
            ? 'Sem dados IEX atuais'
            : liveTrade && !liveTrade.stale
            ? new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'USD' }).format(liveTrade.price)
            : (instrument.lastClose == null
                ? 'Fechamento indisponível'
                : new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'USD' }).format(instrument.lastClose));
        const change = document.createElement('small');
        change.dataset.marketChangeSymbol = instrument.symbol;
        const displayedChange = liveTrade && !liveTrade.stale && instrument.lastClose
            ? ((liveTrade.price - instrument.lastClose) / instrument.lastClose) * 100
            : instrument.changePercent;
        change.className = displayedChange > 0 ? 'is-positive' : (displayedChange < 0 ? 'is-negative' : '');
        row.dataset.marketChange = String(displayedChange ?? Number.NEGATIVE_INFINITY);
        change.textContent = instrument.unavailable
            ? 'Temporariamente indisponível · favorito mantido'
            : displayedChange == null
            ? 'Variação indisponível'
            : `${displayedChange > 0 ? '+' : ''}${new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(displayedChange)}% · ${instrument.exchange} · ${liveTrade && !liveTrade.stale ? 'IEX ao vivo' : 'fechamento'}`;
        if (!instrument.unavailable && (!liveTrade || liveTrade.stale) && instrument.lastBarAt) {
            change.textContent += ` · ${new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/New_York', dateStyle: 'short' }).format(new Date(instrument.lastBarAt))}`;
        }
        if (!instrument.unavailable) {
            const volume = document.createElement('small');
            volume.textContent = `Vol. médio ${new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 }).format(instrument.averageDailyVolume)} IEX/dia`;
            quote.append(volume);
            const session = marketSessionDetails[instrument.exchange];
            const isOpen = session?.status === 'open';
            const nextEvent = isOpen ? session?.nextClose : session?.nextOpen;
            const status = document.createElement('small');
            status.textContent = session?.status === 'open' || session?.status === 'closed'
                ? `${isOpen ? 'Pregão regular · fecha' : 'Fora do pregão regular · abre'} ${nextEvent ? formatMarketTime(nextEvent) + ' ET' : ''}`
                : 'Status da sessão indisponível';
            quote.append(status);
        }
        quote.append(close, change);
        button.append(identity, quote);
        const favorite = document.createElement('button');
        favorite.type = 'button';
        favorite.className = 'asset-favorite';
        favorite.dataset.favoriteSymbol = instrument.symbol;
        const isFavorite = favoriteSymbols.includes(instrument.symbol);
        favorite.textContent = isFavorite ? '★' : '☆';
        favorite.setAttribute('aria-label', (isFavorite ? 'Remover ' : 'Adicionar ') + instrument.symbol + (isFavorite ? ' dos favoritos' : ' aos favoritos'));
        favorite.setAttribute('aria-pressed', String(isFavorite));
        row.append(button, favorite);
        list.append(row);
    });
    if (visibleInstruments.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'asset-filter-empty';
        empty.textContent = favoritesOnly && favoriteSymbols.length === 0
            ? 'Você ainda não adicionou favoritos.'
            : 'Nenhum ativo corresponde à busca.';
        list.append(empty);
    } else if (visibleInstruments.length > marketListLimit) {
        const more = document.createElement('button');
        more.type = 'button';
        more.className = 'market-load-more';
        more.dataset.marketLoadMore = '';
        more.textContent = `Mostrar mais · ${visibleInstruments.length - marketListLimit} restantes`;
        list.append(more);
    }
}

function sortVisibleMarketRows() {
    const list = document.querySelector('[data-assets-list]');
    if (!list) return;
    const rows = [...list.querySelectorAll('.asset-row')];
    rows.sort((left, right) => Number(right.dataset.marketFavorite === 'true') - Number(left.dataset.marketFavorite === 'true')
        || Number(right.dataset.marketOpen === 'true') - Number(left.dataset.marketOpen === 'true')
        || Number(right.dataset.marketChange) - Number(left.dataset.marketChange));
    const more = list.querySelector('[data-market-load-more]');
    rows.forEach((row) => list.insertBefore(row, more));
}

async function refreshVisibleMarketPrices() {
    const list = document.querySelector('[data-assets-list]');
    if (!list || !marketCatalog) return;
    if (Date.now() - lastMarketQuoteRefreshAt < 20_000) return;
    const symbols = [...new Set([...list.querySelectorAll('[data-asset-symbol]')].map((button) => button.dataset.assetSymbol).filter(Boolean))].slice(0, 100);
    if (!symbols.length) return;
    lastMarketQuoteRefreshAt = Date.now();

    await Promise.all(Array.from({ length: Math.ceil(symbols.length / 20) }, async (_, batchIndex) => {
        const batch = symbols.slice(batchIndex * 20, (batchIndex + 1) * 20);
        try {
            const query = new URLSearchParams({ symbols: batch.join(',') });
            const response = await fetch(`/api/market/iex/trades?${query}`, { headers: { Accept: 'application/json' } });
            if (!response.ok) return;
            const payload = await response.json();
            for (const symbol of batch) {
                const trade = payload.trades?.[symbol];
                if (trade && Number.isFinite(Number(trade.price))) liveMarketTrades.set(symbol, trade);
                else liveMarketTrades.delete(symbol);
            }
        } catch {
            // Keep the last completed close visible if live IEX quotes are unavailable.
        }
    }));

    const instruments = Object.values(marketCatalog.exchanges ?? {}).flat();
    for (const symbol of symbols) {
        const trade = liveMarketTrades.get(symbol);
        const instrument = instruments.find((item) => item.symbol === symbol);
        const price = list.querySelector(`[data-market-price-symbol="${symbol}"]`);
        const change = list.querySelector(`[data-market-change-symbol="${symbol}"]`);
        if (!price || !change || !instrument) continue;
        if (!trade || trade.stale) {
            price.textContent = instrument.lastClose == null
                ? 'Fechamento indisponível'
                : new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'USD' }).format(instrument.lastClose);
            change.textContent = instrument.changePercent == null
                ? 'Variação indisponível'
                : `${instrument.changePercent > 0 ? '+' : ''}${new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(instrument.changePercent)}% · ${instrument.exchange} · fechamento`;
            change.classList.toggle('is-positive', instrument.changePercent > 0);
            change.classList.toggle('is-negative', instrument.changePercent < 0);
            const row = price.closest('.asset-row');
            if (row) row.dataset.marketChange = String(instrument.changePercent ?? Number.NEGATIVE_INFINITY);
            continue;
        }
        price.textContent = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'USD' }).format(trade.price);
        const percent = instrument.lastClose ? ((trade.price - instrument.lastClose) / instrument.lastClose) * 100 : null;
        change.textContent = percent == null
            ? 'Variação indisponível · IEX ao vivo'
            : `${percent > 0 ? '+' : ''}${new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(percent)}% · ${instrument.exchange} · IEX ao vivo`;
        change.classList.toggle('is-positive', percent > 0);
        change.classList.toggle('is-negative', percent < 0);
        const row = price.closest('.asset-row');
        if (row) row.dataset.marketChange = String(percent ?? Number.NEGATIVE_INFINITY);
    }
    sortVisibleMarketRows();
}

function scheduleVisibleMarketPriceRefresh() {
    window.clearTimeout(marketQuoteRefreshTimer);
    marketQuoteRefreshTimer = window.setTimeout(refreshVisibleMarketPrices, 700);
}

document.querySelector('[data-market-search]')?.addEventListener('input', () => {
    marketListLimit = 100;
    renderMarketCatalog();
    scheduleVisibleMarketPriceRefresh();
});
document.querySelector('[data-market-status-filter]')?.addEventListener('change', () => {
    marketListLimit = 100;
    renderMarketCatalog();
    scheduleVisibleMarketPriceRefresh();
});
document.querySelector('[data-favorites-only]')?.addEventListener('click', (event) => {
    marketListLimit = 100;
    favoritesOnly = !favoritesOnly;
    event.currentTarget.setAttribute('aria-pressed', String(favoritesOnly));
    event.currentTarget.classList.toggle('is-active', favoritesOnly);
    renderMarketCatalog();
    scheduleVisibleMarketPriceRefresh();
});

async function loadMarketCatalog() {
    const updated = document.querySelector('[data-catalog-updated]');
    try {
        const response = await fetch('/api/market/catalog', { headers: { Accept: 'application/json' } });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const payload = await response.json();
        if (payload.source !== 'Alpaca IEX' || !payload.exchanges) throw new Error('Invalid catalog response');
        marketCatalog = payload;
        if (Array.isArray(payload.providerSymbols)) {
            const providerSymbols = new Set(payload.providerSymbols);
            const removed = favoriteSymbols.filter((symbol) => !providerSymbols.has(symbol));
            if (removed.length) {
                favoriteSymbols = favoriteSymbols.filter((symbol) => providerSymbols.has(symbol));
                removed.forEach((symbol) => { delete favoriteDetails[symbol]; });
                try {
                    localStorage.setItem(favoriteStorageKey, JSON.stringify(favoriteSymbols));
                    localStorage.setItem(favoriteMetaStorageKey, JSON.stringify(favoriteDetails));
                } catch {
                    // The current page still removes the unavailable favorite.
                }
                showRemovedFavoritesNotice(removed);
            }
        }
        if (updated && payload.refreshedAt) updated.textContent = `Atualizado ${formatET(payload.refreshedAt, { hour: '2-digit', minute: '2-digit', hour12: false })} ET · a cada 3 horas`;
    } catch {
        marketCatalog = null;
        if (updated) updated.textContent = 'Catálogo IEX indisponível';
    }
    renderMarketCatalog();
    scheduleVisibleMarketPriceRefresh();
}

document.querySelector('[data-assets-list]')?.addEventListener('click', (event) => {
    if (event.target.closest('[data-market-load-more]')) {
        marketListLimit += 100;
        renderMarketCatalog();
        scheduleVisibleMarketPriceRefresh();
        return;
    }
    const favorite = event.target.closest('[data-favorite-symbol]');
    if (favorite) {
        const symbol = favorite.dataset.favoriteSymbol;
        if (favoriteSymbols.includes(symbol)) {
            favoriteSymbols = favoriteSymbols.filter((item) => item !== symbol);
            delete favoriteDetails[symbol];
        } else if (favoriteSymbols.length < 10) {
            favoriteSymbols.push(symbol);
            const instrument = Object.values(marketCatalog?.exchanges ?? {}).flat().find((item) => item.symbol === symbol);
            if (instrument) favoriteDetails[symbol] = { name: instrument.name, exchange: instrument.exchange };
        }
        else {
            favorite.title = 'Limite de 10 favoritos atingido';
            return;
        }
        try {
            localStorage.setItem(favoriteStorageKey, JSON.stringify(favoriteSymbols));
            localStorage.setItem(favoriteMetaStorageKey, JSON.stringify(favoriteDetails));
        } catch { /* Browser storage can be disabled. */ }
        renderMarketCatalog();
        scheduleVisibleMarketPriceRefresh();
        return;
    }
    const button = event.target.closest('[data-asset-symbol]');
    if (!button || !marketCatalog) return;
    selectedSymbol = button.dataset.assetSymbol;
    marketBars = [];
    formingBar = null;
    const instrument = Object.values(marketCatalog.exchanges ?? {}).flat().find((item) => item.symbol === selectedSymbol);
    if (instrument?.exchange) {
        selectedExchange = instrument.exchange;
        document.querySelectorAll('[data-exchange]').forEach((tab) => {
            const selected = tab.dataset.exchange === selectedExchange;
            tab.classList.toggle('is-selected', selected);
            tab.setAttribute('aria-selected', String(selected));
        });
    }
    document.querySelector('[data-chart-symbol]').textContent = selectedSymbol;
    document.querySelector('[data-chart-title-symbol]').textContent = selectedSymbol;
    const chartName = document.querySelector('[data-chart-name]');
    if (chartName) chartName.textContent = `${instrument?.name ?? selectedSymbol} · cotações da IEX`;
    renderMarketCatalog();
    scheduleVisibleMarketPriceRefresh();
    loadBars();
    loadLatestTrade();
});

document.querySelector('[data-dismiss-favorites-notice]')?.addEventListener('click', () => {
    document.querySelector('[data-favorites-notice]')?.setAttribute('hidden', '');
    try { localStorage.removeItem(removedFavoriteNoticeKey); } catch { /* Browser storage can be disabled. */ }
});

document.querySelectorAll('[data-interval]').forEach((button) => {
    button.addEventListener('click', () => {
        selectedInterval = Number(button.dataset.interval);
        loadBars();
    });
});

loadBars();
loadLatestTrade();
loadMarketCatalog();
window.setInterval(loadLatestTrade, 15_000);
window.setInterval(loadBars, 15_000);
window.setInterval(updateChartCountdown, 1000);
window.setInterval(refreshVisibleMarketPrices, 30_000);
window.setInterval(loadMarketCatalog, 3 * 60 * 60 * 1000);
if (chartCanvas && 'ResizeObserver' in window) new ResizeObserver(renderCandles).observe(chartCanvas);

const initialPanel = location.hash.slice(1);
if (pageNames[initialPanel]) showPanel(initialPanel);
