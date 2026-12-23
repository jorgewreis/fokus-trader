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
        const title = document.querySelector('[data-exchange-title]');
        if (title) title.textContent = `Lista da ${button.dataset.exchange} pendente`;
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
        const nextEvent = isOpen ? nyse.nextClose : nyse.nextOpen;
        const eventLabel = isOpen ? 'fecha' : 'abre';
        const sessionText = nextEvent
            ? `${isOpen ? 'Aberto agora' : 'Fechado'} · ${eventLabel} às ${formatMarketTime(nextEvent)} ET`
            : (isOpen ? 'Aberto agora' : 'Fechado');

        if (sessionLabel) sessionLabel.textContent = sessionText;
        if (sessionSummary) sessionSummary.textContent = sessionText;
        marketIndicator?.classList.toggle('is-open', isOpen);
        marketIndicator?.classList.toggle('is-closed', !isOpen);
    } catch {
        if (sessionLabel) sessionLabel.textContent = 'Status de mercado indisponível';
        if (sessionSummary) sessionSummary.textContent = 'Status de mercado indisponível';
        marketIndicator?.classList.remove('is-open', 'is-closed');
    }
}
loadMarketSession();
window.setInterval(loadMarketSession, 60_000);

const chartCanvas = document.querySelector('[data-chart-canvas]');
const chartEmptyState = document.querySelector('[data-chart-empty-state]');
const chartMessage = document.querySelector('[data-chart-message]');
const selectedSymbol = document.querySelector('[data-chart-symbol]')?.textContent.trim() || 'AAPL';
const chartRegion = document.querySelector('.chart-canvas');
let marketBars = [];
let selectedInterval = 1;
let barsRequestId = 0;

function formatET(value, options = { hour: '2-digit', minute: '2-digit', hour12: false }) {
    return new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/New_York', ...options }).format(new Date(value));
}

function renderCandles() {
    if (!chartCanvas || !marketBars.length || !chartRegion) return;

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

    const visible = marketBars.slice(-150);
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
    chartCanvas.hidden = true;
    chartEmptyState.hidden = false;
    if (chartMessage) chartMessage.textContent = 'Carregando histórico IEX de até 30 dias';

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
        if (!marketBars.length) {
            chartCanvas.hidden = true;
            chartEmptyState.hidden = false;
            if (chartMessage) chartMessage.textContent = 'Nenhum candle IEX disponível nesta janela';
            return;
        }

        chartCanvas.hidden = false;
        chartEmptyState.hidden = true;
        const footer = document.querySelector('[data-chart-footer-state]');
        const updated = document.querySelector('[data-chart-updated]');
        if (footer) footer.textContent = `${marketBars.length} candles · origem IEX`;
        document.querySelector('[data-chart-footer-dot]')?.classList.add('is-live');
        if (updated) updated.textContent = `Última vela ${formatET(marketBars[marketBars.length - 1].time)} ET`;
        renderCandles();
    } catch {
        if (requestId !== barsRequestId) return;
        chartCanvas.hidden = true;
        chartEmptyState.hidden = false;
        if (chartMessage) chartMessage.textContent = 'Dados IEX indisponíveis no momento';
        const footer = document.querySelector('[data-chart-footer-state]');
        if (footer) footer.textContent = 'Falha ao carregar candles IEX';
        document.querySelector('[data-chart-footer-dot]')?.classList.remove('is-live');
    }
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

        if (status) status.textContent = payload.streamStatus === 'connected' ? 'Alpaca IEX conectado' : 'Alpaca IEX · REST';
        dot?.classList.toggle('is-live', Boolean(trade && !trade.stale));

        if (!trade || trade.stale) {
            price.textContent = '—';
            state.textContent = trade ? `Sem atualização recente · último trade há ${trade.ageSeconds}s` : 'Aguardando negociação IEX';
            return;
        }

        price.textContent = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'USD' }).format(trade.price);
        state.textContent = `IEX · atualizado há ${trade.ageSeconds}s`;
    } catch {
        if (status) status.textContent = 'Alpaca IEX indisponível';
        dot?.classList.remove('is-live');
        price.textContent = '—';
        state.textContent = 'Aguardando conexão com IEX';
    }
}

document.querySelectorAll('[data-interval]').forEach((button) => {
    button.addEventListener('click', () => {
        selectedInterval = Number(button.dataset.interval);
        loadBars();
    });
});

loadBars();
loadLatestTrade();
window.setInterval(loadLatestTrade, 5_000);
if (chartCanvas && 'ResizeObserver' in window) new ResizeObserver(renderCandles).observe(chartCanvas);

const initialPanel = location.hash.slice(1);
if (pageNames[initialPanel]) showPanel(initialPanel);
