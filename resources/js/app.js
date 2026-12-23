const shell = document.querySelector('[data-app-shell]');

const accessibilityStorageKey = 'fokus-trader-accessibility';
const accessibilityDefaults = { theme: 'system', textSize: 'medium', contrast: 'default' };
let accessibilityPreferences = { ...accessibilityDefaults };
try { accessibilityPreferences = { ...accessibilityDefaults, ...JSON.parse(localStorage.getItem(accessibilityStorageKey) || '{}') }; } catch {}
function applyAccessibilityPreferences() {
    const root = document.documentElement;
    const systemDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? true;
    root.dataset.theme = accessibilityPreferences.theme === 'system' ? (systemDark ? 'dark' : 'dark') : accessibilityPreferences.theme;
    root.dataset.textSize = accessibilityPreferences.textSize;
    root.dataset.contrast = accessibilityPreferences.contrast;
    document.querySelectorAll('[data-accessibility]').forEach((control) => { control.value = accessibilityPreferences[control.dataset.accessibility]; });
}
applyAccessibilityPreferences();
document.querySelectorAll('[data-accessibility]').forEach((control) => {
    control.addEventListener('change', () => {
        accessibilityPreferences[control.dataset.accessibility] = control.value;
        localStorage.setItem(accessibilityStorageKey, JSON.stringify(accessibilityPreferences));
        applyAccessibilityPreferences();
        const status = document.querySelector('[data-accessibility-status]');
        if (status) status.textContent = 'Preferências de acessibilidade salvas neste dispositivo.';
    });
});
window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', applyAccessibilityPreferences);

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
let visibleBarCount = 65;
let panOffset = 0;
const defaultIndicatorConfig = { sma: true, rsi: true, macd: true, bollinger: true, smaPeriod: 20, rsiPeriod: 14, bollingerPeriod: 20, macdFastPeriod: 12, macdSlowPeriod: 26, macdSignalPeriod: 9 };
let indicatorConfig = { ...defaultIndicatorConfig };
const layoutKey = 'fokus-trader-chart-layout-v1';
const layoutUndoStack = [];
const signalsKey = 'fokus-trader-signals-v1';
let savedSignals = [];
const evaluatedSymbols = new Map();
try {
    const storedSignals = JSON.parse(localStorage.getItem(signalsKey) || '[]');
    if (Array.isArray(storedSignals)) savedSignals = storedSignals.filter((signal) => Date.now() - Date.parse(signal.time) <= 30 * 86400_000).slice(0, 500);
} catch { savedSignals = []; }
const strategiesStorageKey = 'fokus-trader-strategies-v1';
let savedStrategies = [];
let editingStrategyId = null;
const lastStrategyBacktest = new Map();
const demoAccountStorageKey = 'fokus-trader-demo-account-v1';
let demoAccount = { balanceBrl: 10000, maximumStakeBrl: 1000, trades: [], notifications: [], riskDaily: {}, payoutPercentBySymbol: {}, riskSettings: { dailyLossLimitBrl: 500, maximumOperationsPerDay: 100, timezone: 'local', stableSeconds: 60 } };
let usdBrlQuote = null;
const maximumFxAgeMilliseconds = 96 * 60 * 60_000;
let serverStateReady = false;
let serverStateSyncTimer = null;
let serverStateUpdatedAt = null;
let serverStateSyncInFlight = false;
let serverStateDirty = false;
let marketConnectionStableSince = null;
let latestMarketConnection = { status: 'connecting', lastDataAt: null };
let dailyRiskBlocked = false;
let lastMarketRefreshAt = 0;
let activeBarAbortController = null;
let errorLogEntries = [];
function clientStateValues() {
    const values = {};
    for (let index = 0; index < localStorage.length; index++) {
        const key = localStorage.key(index);
        if (key?.startsWith('fokus-trader-')) values[key] = localStorage.getItem(key);
    }
    return values;
}
function queueServerStateSync() {
    if (!serverStateReady) return;
    serverStateDirty = true;
    window.clearTimeout(serverStateSyncTimer);
    serverStateSyncTimer = window.setTimeout(async () => {
        if (serverStateSyncInFlight) { serverStateSyncTimer = window.setTimeout(queueServerStateSync, 1000); return; }
        serverStateSyncInFlight = true;
        try {
            const response = await fetch('/api/trader/state', { method: 'PUT', headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify({ values: clientStateValues(), updatedAt: serverStateUpdatedAt }) });
            if (response.status === 409) {
                await response.json();
                document.querySelector('[data-settings-sync-status]')?.replaceChildren(document.createTextNode('Conflito entre sessões: alterações não salvas. Recarregue para obter o estado atual.'));
                recordClientError('state_sync_conflict', 'persistencia');
                return;
            }
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const result = await response.json(); serverStateUpdatedAt = result.updatedAt ?? serverStateUpdatedAt;
            serverStateDirty = false;
            document.querySelector('[data-settings-sync-status]')?.replaceChildren(document.createTextNode('Sincronizado no servidor'));
        } catch {
            document.querySelector('[data-settings-sync-status]')?.replaceChildren(document.createTextNode('Sincronização indisponível'));
            recordClientError('state_sync_failed', 'persistencia');
        } finally {
            serverStateSyncInFlight = false;
        }
    }, 800);
}
async function hydrateServerState() {
    try {
        const response = await fetch('/api/trader/state', { headers: { Accept: 'application/json' } });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const payload = await response.json();
        if (serverStateReady && payload.updatedAt && payload.updatedAt === serverStateUpdatedAt) return;
        if (serverStateReady && serverStateDirty) {
            document.querySelector('[data-settings-sync-status]')?.replaceChildren(document.createTextNode('Conflito entre sessões: alterações não salvas. Recarregue para obter o estado atual.'));
            return;
        }
        const values = payload.values && typeof payload.values === 'object' ? payload.values : {};
        if (Object.keys(values).length) {
            for (let index = localStorage.length - 1; index >= 0; index--) {
                const key = localStorage.key(index);
                if (key?.startsWith('fokus-trader-')) localStorage.removeItem(key);
            }
            Object.entries(values).forEach(([key, value]) => { if (key.startsWith('fokus-trader-') && typeof value === 'string') localStorage.setItem(key, value); });
            try {
                const signals = JSON.parse(localStorage.getItem(signalsKey) || '[]');
                savedSignals = Array.isArray(signals) ? signals.filter((item) => Date.now() - Date.parse(item.time) <= 30 * 86400_000).slice(0, 500) : [];
                localStorage.setItem(signalsKey, JSON.stringify(savedSignals));
                const strategies = JSON.parse(localStorage.getItem(strategiesStorageKey) || '[]');
                savedStrategies = Array.isArray(strategies) ? strategies : [];
                const account = JSON.parse(localStorage.getItem(demoAccountStorageKey) || 'null');
                if (account && typeof account === 'object') demoAccount = { ...demoAccount, ...account, trades: Array.isArray(account.trades) ? retainDemoTrades(account.trades.filter((trade) => trade && typeof trade.id === 'string')) : [], notifications: Array.isArray(account.notifications) ? account.notifications.filter((item) => Date.now() - Date.parse(item.createdAt) <= 30 * 86400_000).slice(-200) : [] };
                localStorage.setItem(demoAccountStorageKey, JSON.stringify(demoAccount));
                favoriteSymbols = JSON.parse(localStorage.getItem(favoriteStorageKey) || '[]');
                favoriteDetails = JSON.parse(localStorage.getItem(favoriteMetaStorageKey) || '{}');
                applyLayout(layoutFor());
            } catch { /* Ignore malformed persisted values and preserve defaults. */ }
            renderSignals(); renderStrategies(); renderDemoAccount(); renderMarketCatalog();
        }
        serverStateReady = true;
        serverStateUpdatedAt = payload.updatedAt ?? serverStateUpdatedAt;
        queueServerStateSync();
        document.querySelector('[data-settings-sync-status]')?.replaceChildren(document.createTextNode('Sincronizado no servidor'));
    } catch {
        document.querySelector('[data-settings-sync-status]')?.replaceChildren(document.createTextNode('Servidor indisponível · cópia local ativa'));
        recordClientError('state_hydration_failed', 'persistencia');
    }
}
function recordClientError(code, component) {
    fetch('/api/trader/client-errors', { method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify({ code, component }) }).catch(() => {});
}
try {
    const storedStrategies = JSON.parse(localStorage.getItem(strategiesStorageKey) || '[]');
    if (Array.isArray(storedStrategies)) savedStrategies = storedStrategies.filter((strategy) => strategy && typeof strategy.id === 'string' && typeof strategy.name === 'string');
} catch { savedStrategies = []; }
try {
    const storedAccount = JSON.parse(localStorage.getItem(demoAccountStorageKey) || 'null');
    if (storedAccount && typeof storedAccount === 'object') demoAccount = {
        balanceBrl: Math.max(0, Number(storedAccount.balanceBrl) || 0),
        maximumStakeBrl: Math.max(1, Number(storedAccount.maximumStakeBrl) || 1000),
        trades: Array.isArray(storedAccount.trades) ? storedAccount.trades.filter((trade) => trade && typeof trade.id === 'string').slice(-500) : [],
        notifications: Array.isArray(storedAccount.notifications) ? storedAccount.notifications.filter((item) => Date.now() - Date.parse(item.createdAt) <= 30 * 86400_000).slice(-200) : [],
        riskDaily: storedAccount.riskDaily && typeof storedAccount.riskDaily === 'object' ? storedAccount.riskDaily : {},
        payoutPercentBySymbol: storedAccount.payoutPercentBySymbol && typeof storedAccount.payoutPercentBySymbol === 'object' ? storedAccount.payoutPercentBySymbol : {},
        riskSettings: { dailyLossLimitBrl: 500, maximumOperationsPerDay: 100, timezone: 'local', stableSeconds: 60, ...(storedAccount.riskSettings ?? {}) },
    };
} catch { /* Start a fresh simulated account if browser storage is invalid. */ }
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
    try { localStorage.setItem(removedFavoriteNoticeKey, notice); queueServerStateSync(); } catch { /* Browser storage can be disabled. */ }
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

function layoutFor(symbol = selectedSymbol) {
    try { return JSON.parse(localStorage.getItem(layoutKey) || '{}')[symbol] ?? null; } catch { return null; }
}

function syncIndicatorControls() {
    document.querySelectorAll('[data-indicator]').forEach((control) => { control.checked = Boolean(indicatorConfig[control.dataset.indicator]); });
    document.querySelectorAll('[data-indicator-period]').forEach((control) => { control.value = indicatorConfig[`${control.dataset.indicatorPeriod}Period`]; });
    document.querySelector('[data-indicator-symbol]')?.replaceChildren(document.createTextNode(selectedSymbol));
}

function saveLayout() {
    try {
        const layouts = JSON.parse(localStorage.getItem(layoutKey) || '{}');
        layouts[selectedSymbol] = { interval: selectedInterval, visibleBarCount, panOffset, indicators: indicatorConfig };
        localStorage.setItem(layoutKey, JSON.stringify(layouts));
        queueServerStateSync();
    } catch { /* Private browsing or storage quotas do not block chart use. */ }
}

function rememberLayout() {
    layoutUndoStack.push({ interval: selectedInterval, visibleBarCount, panOffset, indicators: { ...indicatorConfig } });
    if (layoutUndoStack.length > 20) layoutUndoStack.shift();
    const undo = document.querySelector('[data-chart-undo]');
    if (undo) undo.disabled = false;
}

function applyLayout(layout) {
    if (!layout || typeof layout !== 'object') return;
    if ([1, 2, 5, 15].includes(Number(layout.interval))) selectedInterval = Number(layout.interval);
    if (Number.isFinite(Number(layout.visibleBarCount))) visibleBarCount = Math.max(20, Math.min(250, Number(layout.visibleBarCount)));
    panOffset = Number.isFinite(Number(layout.panOffset)) ? Math.max(0, Number(layout.panOffset)) : 0;
    if (layout.indicators && typeof layout.indicators === 'object') {
        indicatorConfig = { ...defaultIndicatorConfig, ...layout.indicators };
        const limits = { smaPeriod: [2, 200], rsiPeriod: [2, 100], bollingerPeriod: [5, 100], macdFastPeriod: [2, 50], macdSlowPeriod: [5, 100], macdSignalPeriod: [2, 50] };
        for (const [key, [minimum, maximum]] of Object.entries(limits)) indicatorConfig[key] = Math.max(minimum, Math.min(maximum, Number(indicatorConfig[key]) || defaultIndicatorConfig[key]));
        if (indicatorConfig.macdFastPeriod >= indicatorConfig.macdSlowPeriod) indicatorConfig.macdSlowPeriod = Math.min(100, indicatorConfig.macdFastPeriod + 1);
    }
    document.querySelectorAll('[data-interval]').forEach((button) => {
        const active = Number(button.dataset.interval) === selectedInterval;
        button.classList.toggle('is-selected', active);
        button.setAttribute('aria-pressed', String(active));
    });
    syncIndicatorControls();
}

applyLayout(layoutFor());

function meanAt(values, period) {
    const result = Array(values.length).fill(null);
    let sum = 0;
    for (let index = 0; index < values.length; index++) {
        sum += values[index];
        if (index >= period) sum -= values[index - period];
        if (index >= period - 1) result[index] = sum / period;
    }
    return result;
}

function emaAt(values, period) {
    const result = Array(values.length).fill(null);
    const seed = meanAt(values, period);
    if (values.length < period) return result;
    const multiplier = 2 / (period + 1);
    result[period - 1] = seed[period - 1];
    for (let index = period; index < values.length; index++) result[index] = (values[index] - result[index - 1]) * multiplier + result[index - 1];
    return result;
}

function calculateIndicators(bars, config = indicatorConfig) {
    const closes = bars.map((bar) => Number(bar.close));
    const sma = meanAt(closes, config.smaPeriod);
    const basis = meanAt(closes, config.bollingerPeriod);
    const upper = Array(closes.length).fill(null);
    const lower = Array(closes.length).fill(null);
    for (let index = config.bollingerPeriod - 1; index < closes.length; index++) {
        const period = closes.slice(index - config.bollingerPeriod + 1, index + 1);
        const variance = period.reduce((sum, value) => sum + (value - basis[index]) ** 2, 0) / config.bollingerPeriod;
        const deviation = Math.sqrt(variance) * 2;
        upper[index] = basis[index] + deviation;
        lower[index] = basis[index] - deviation;
    }
    const changes = closes.map((value, index) => index === 0 ? 0 : value - closes[index - 1]);
    const gains = changes.map((value) => Math.max(value, 0));
    const losses = changes.map((value) => Math.max(-value, 0));
    const avgGain = Array(closes.length).fill(null);
    const avgLoss = Array(closes.length).fill(null);
    const rsi = Array(closes.length).fill(null);
    const period = config.rsiPeriod;
    if (closes.length > period) {
        avgGain[period] = gains.slice(1, period + 1).reduce((a, b) => a + b, 0) / period;
        avgLoss[period] = losses.slice(1, period + 1).reduce((a, b) => a + b, 0) / period;
        for (let index = period + 1; index < closes.length; index++) {
            avgGain[index] = ((avgGain[index - 1] * (period - 1)) + gains[index]) / period;
            avgLoss[index] = ((avgLoss[index - 1] * (period - 1)) + losses[index]) / period;
        }
        for (let index = period; index < closes.length; index++) rsi[index] = avgLoss[index] === 0 ? 100 : 100 - (100 / (1 + avgGain[index] / avgLoss[index]));
    }
    const fast = emaAt(closes, config.macdFastPeriod);
    const slow = emaAt(closes, config.macdSlowPeriod);
    const macd = closes.map((_, index) => fast[index] === null || slow[index] === null ? null : fast[index] - slow[index]);
    const firstMacdIndex = macd.findIndex(Number.isFinite);
    const macdSignal = Array(macd.length).fill(null);
    const firstSignalIndex = firstMacdIndex + config.macdSignalPeriod - 1;
    if (firstSignalIndex < macd.length && firstMacdIndex >= 0) {
        const multiplier = 2 / (config.macdSignalPeriod + 1);
        macdSignal[firstSignalIndex] = macd.slice(firstMacdIndex, firstSignalIndex + 1).reduce((sum, value) => sum + value, 0) / config.macdSignalPeriod;
        for (let index = firstSignalIndex + 1; index < macd.length; index++) macdSignal[index] = (macd[index] - macdSignal[index - 1]) * multiplier + macdSignal[index - 1];
    }
    return { sma, basis, upper, lower, rsi, macd, macdSignal, histogram: macd.map((value, index) => value === null || macdSignal[index] === null ? null : value - macdSignal[index]) };
}

function drawSeries(context, values, xFor, yFor, color, width = 1.2, dash = []) {
    context.beginPath();
    context.strokeStyle = color;
    context.lineWidth = width;
    context.setLineDash(dash);
    let started = false;
    values.forEach((value, index) => {
        if (!Number.isFinite(value)) { started = false; return; }
        const x = xFor(index); const y = yFor(value);
        if (!started) { context.moveTo(x, y); started = true; } else context.lineTo(x, y);
    });
    context.stroke(); context.setLineDash([]);
}

function drawIndicatorPanel(canvas, series, referenceLines = []) {
    if (!canvas) return;
    const width = Math.max(1, canvas.clientWidth); const height = Math.max(1, canvas.clientHeight); const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
    const context = canvas.getContext('2d'); context.setTransform(ratio, 0, 0, ratio, 0, 0); context.clearRect(0, 0, width, height);
    const numbers = series.flatMap((values) => values.filter(Number.isFinite));
    if (!numbers.length) return;
    let min = Math.min(...numbers); let max = Math.max(...numbers); if (max === min) { max += 1; min -= 1; }
    const pad = 7; const xFor = (index) => pad + index * (width - pad * 2) / Math.max(series[0].length - 1, 1); const yFor = (value) => pad + (max - value) / (max - min) * (height - pad * 2);
    referenceLines.forEach((line) => { if (line >= min && line <= max) { context.strokeStyle = '#27323a'; context.setLineDash([3, 3]); context.beginPath(); context.moveTo(pad, yFor(line)); context.lineTo(width - pad, yFor(line)); context.stroke(); context.setLineDash([]); } });
    ['#e5bd69', '#8dacf6', '#71d9a9'].forEach((color, index) => drawSeries(context, series[index] || [], xFor, yFor, color, 1.3));
}

function persistSignals() {
    const cutoff = Date.now() - 30 * 86400_000;
    savedSignals = savedSignals.filter((signal) => Date.parse(signal.time) >= cutoff).slice(0, 500);
    try { localStorage.setItem(signalsKey, JSON.stringify(savedSignals)); } catch { /* Keep current session signals if storage is unavailable. */ }
    queueServerStateSync();
    renderSignals();
}

function renderSignals() {
    const list = document.querySelector('[data-signal-list]');
    if (!list) return;
    const symbolFilter = document.querySelector('[data-signal-symbol]')?.value || 'all';
    const days = Number(document.querySelector('[data-signal-period]')?.value || 30);
    const cutoff = Date.now() - days * 86400_000;
    const visible = savedSignals.filter((signal) => Date.parse(signal.time) >= cutoff && (symbolFilter === 'all' || signal.symbol === symbolFilter)).sort((a, b) => Date.parse(b.time) - Date.parse(a.time));
    const select = document.querySelector('[data-signal-symbol]');
    if (select) {
        const symbols = [...new Set(savedSignals.map((signal) => signal.symbol))].sort();
        const selected = select.value;
        select.replaceChildren(new Option('Todos os ativos', 'all'), ...symbols.map((symbol) => new Option(symbol, symbol)));
        select.value = symbols.includes(selected) ? selected : 'all';
    }
    list.replaceChildren();
    if (!visible.length) {
        const empty = document.createElement('p'); empty.className = 'signal-empty'; empty.textContent = 'Nenhum sinal confirmado para os filtros selecionados.'; list.append(empty); return;
    }
    visible.forEach((signal) => {
        const card = document.createElement('article'); card.className = `signal-card is-${signal.direction === 'alta' ? 'up' : 'down'}`;
        const identity = document.createElement('div'); identity.className = 'signal-identity';
        const heading = document.createElement('strong'); heading.textContent = `${signal.symbol} · ${signal.direction === 'alta' ? 'Alta' : 'Baixa'}`;
        const time = document.createElement('small'); time.textContent = `${formatET(signal.time, { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })} ET · candle fechado`;
        identity.append(heading, time);
        const explanation = document.createElement('div'); explanation.className = 'signal-copy';
        const detail = document.createElement('strong'); detail.textContent = signal.explanation;
        const conditions = document.createElement('small'); conditions.textContent = `Condições: ${signal.conditions.join(' · ')} · IEX`;
        explanation.append(detail, conditions);
        const confidence = document.createElement('div'); confidence.className = 'signal-confidence'; confidence.textContent = `${Number(signal.confidence).toFixed(2)}%`;
        const source = document.createElement('small'); source.textContent = signal.backtestSamples ? `Backtest · 5 candles: ${(signal.hitRate * 100).toFixed(2)}% · ${signal.backtestSamples} ocorrências` : 'Backtest neutro · sem amostra'; confidence.append(source);
        card.append(identity, explanation, confidence); list.append(card);
    });
}

const brlFormatter = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const demoFxState = document.querySelector('[data-demo-fx-state]');
const demoRecent = document.querySelector('[data-demo-recent]');
function persistDemoAccount() {
    demoAccount.trades = retainDemoTrades(demoAccount.trades);
    demoAccount.notifications = (demoAccount.notifications ?? []).filter((item) => Date.parse(item.createdAt) >= cutoff).slice(-200);
    demoAccount.riskDaily = Object.fromEntries(Object.entries(demoAccount.riskDaily ?? {}).sort(([left], [right]) => left.localeCompare(right)).slice(-45));
    try { localStorage.setItem(demoAccountStorageKey, JSON.stringify(demoAccount)); } catch { /* Keep the current session if browser storage is unavailable. */ }
    queueServerStateSync();
    renderDemoAccount();
    renderHistory();
}

function retainDemoTrades(trades) {
    const cutoff = Date.now() - 30 * 86400_000;
    const active = trades.filter((trade) => trade && ['open', 'pending_quote'].includes(trade.status));
    const historyLimit = Math.max(0, 500 - active.length);
    const recentTrades = trades.filter((trade) => trade && !['open', 'pending_quote'].includes(trade.status) && Date.parse(trade.placedAt) >= cutoff);
    const recent = historyLimit > 0 ? recentTrades.slice(-historyLimit) : [];

    return [...recent, ...active].sort((left, right) => Date.parse(left.placedAt) - Date.parse(right.placedAt));
}

function renderDemoAccount() {
    const balance = document.querySelector('[data-demo-balance]');
    if (balance) balance.textContent = brlFormatter.format(demoAccount.balanceBrl);
    const balanceInput = document.querySelector('[data-demo-balance-input]');
    const maximumInput = document.querySelector('[data-demo-maximum-stake]');
    const riskLossInput = document.querySelector('[data-risk-daily-loss]');
    const riskCountInput = document.querySelector('[data-risk-daily-count]');
    const riskZoneInput = document.querySelector('[data-risk-timezone]');
    const riskStableInput = document.querySelector('[data-risk-stable-seconds]');
    if (balanceInput && document.activeElement !== balanceInput) balanceInput.value = demoAccount.balanceBrl.toFixed(2);
    if (maximumInput && document.activeElement !== maximumInput) maximumInput.value = demoAccount.maximumStakeBrl.toFixed(2);
    const risk = demoAccount.riskSettings ??= { dailyLossLimitBrl: 500, maximumOperationsPerDay: 100, timezone: 'local', stableSeconds: 60 };
    if (riskLossInput && document.activeElement !== riskLossInput) riskLossInput.value = String(risk.dailyLossLimitBrl ?? 500);
    if (riskCountInput && document.activeElement !== riskCountInput) riskCountInput.value = String(risk.maximumOperationsPerDay ?? 100);
    if (riskZoneInput && document.activeElement !== riskZoneInput) riskZoneInput.value = risk.timezone ?? 'local';
    if (riskStableInput && document.activeElement !== riskStableInput) riskStableInput.value = String(risk.stableSeconds ?? 60);
    const stakeInput = document.querySelector('[data-demo-stake]');
    if (stakeInput) stakeInput.max = String(demoAccount.maximumStakeBrl);
    const strategySelect = document.querySelector('[data-demo-strategy]');
    if (strategySelect) {
        const selected = strategySelect.value;
        strategySelect.replaceChildren(new Option('Operação manual', ''), ...savedStrategies.filter((item) => item.active).map((item) => new Option(item.name, item.id)));
        strategySelect.value = selected;
    }
    if (demoRecent) {
        demoRecent.replaceChildren();
        const trades = [...demoAccount.trades].sort((a, b) => Date.parse(b.placedAt) - Date.parse(a.placedAt)).slice(0, 10);
        if (!trades.length) {
            const empty = document.createElement('small'); empty.textContent = 'Nenhuma operação simulada.'; demoRecent.append(empty);
        }
        trades.forEach((trade) => {
            const row = document.createElement('div'); row.className = `demo-trade-row is-${trade.status}`;
            const title = document.createElement('strong'); title.textContent = `${trade.symbol} · ${trade.side === 'alta' ? 'Alta' : 'Baixa'} · ${brlFormatter.format(trade.stakeBrl)}`;
            const detail = document.createElement('small');
            const resultText = trade.status === 'open'
                ? `Aberta até ${new Date(trade.expiresAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
                : trade.status === 'pending_quote'
                    ? 'Vencida · aguardando cotação IEX posterior ao vencimento'
                    : `${trade.resultLabel} · ${brlFormatter.format(trade.netBrl ?? 0)}`;
            detail.textContent = `${resultText} · taxa USD/BRL ${Number(trade.fxRate).toFixed(4)} (${trade.fxEffectiveDate})`;
            row.append(title, detail); demoRecent.append(row);
        });
    }
    const controls = document.querySelectorAll('[data-demo-side]');
    const freshFx = usdBrlQuote && usdBrlQuote.available && Date.now() - Date.parse(usdBrlQuote.fetchedAt) <= maximumFxAgeMilliseconds;
    updateRiskState();
    controls.forEach((button) => { button.disabled = !freshFx || dailyRiskBlocked || !isMarketConnectionStable(); });
    if (!freshFx && demoFxState) {
        demoFxState.classList.add('is-warning');
        demoFxState.textContent = 'Operações bloqueadas: cotação diária USD/BRL indisponível ou com mais de 96 horas.';
    }
}

function riskTimezone() {
    const configured = demoAccount.riskSettings?.timezone ?? 'local';
    return configured === 'local' ? Intl.DateTimeFormat().resolvedOptions().timeZone : configured;
}
function riskDayKey(time = new Date()) {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: riskTimezone(), year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(time);
    return `${parts.find((part) => part.type === 'year')?.value}-${parts.find((part) => part.type === 'month')?.value}-${parts.find((part) => part.type === 'day')?.value}`;
}
function dailyRiskStats() {
    const today = riskDayKey();
    const bucket = riskDayBucket(today);
    return { today, operations: Number(bucket.operations), lossBrl: Math.max(0, -Number(bucket.netBrl)) };
}
function riskDayBucket(day = riskDayKey()) {
    demoAccount.riskDaily ??= {};
    if (!demoAccount.riskDaily[day] || !Number.isFinite(Number(demoAccount.riskDaily[day].operations)) || !Number.isFinite(Number(demoAccount.riskDaily[day].netBrl))) {
        const existing = demoAccount.trades.filter((trade) => (trade.riskDay ?? riskDayKey(new Date(trade.placedAt))) === day);
        demoAccount.riskDaily[day] = { operations: existing.length, netBrl: existing.reduce((sum, trade) => sum + (trade.status === 'open' ? 0 : Number(trade.netBrl ?? 0)), 0) };
    }
    return demoAccount.riskDaily[day];
}
function isMarketConnectionStable() {
    const seconds = Number(demoAccount.riskSettings?.stableSeconds ?? 60);
    return latestMarketConnection.status === 'connected' && marketConnectionStableSince !== null && Date.now() - marketConnectionStableSince >= seconds * 1000;
}
function updateRiskState() {
    const stats = dailyRiskStats();
    const settings = demoAccount.riskSettings ?? { dailyLossLimitBrl: 500, maximumOperationsPerDay: 100 };
    const lossHit = stats.lossBrl >= Number(settings.dailyLossLimitBrl ?? 500);
    const countHit = stats.operations >= Number(settings.maximumOperationsPerDay ?? 100);
    dailyRiskBlocked = lossHit || countHit;
    const summary = document.querySelector('[data-risk-summary]');
    if (summary) summary.textContent = `${stats.operations}/${settings.maximumOperationsPerDay ?? 100} ops · ${brlFormatter.format(stats.lossBrl)} perda`;
    const status = document.querySelector('[data-demo-operation-status]');
    if (status && (lossHit || countHit)) status.textContent = `Limite diário atingido${lossHit ? ` (${brlFormatter.format(settings.dailyLossLimitBrl ?? 500)} de perda)` : ''}${countHit ? ` (${settings.maximumOperationsPerDay ?? 100} operações)` : ''}. Novas operações e estratégias pausadas até amanhã, ${riskTimezone()}.`;
    else if (status && latestMarketConnection.status !== 'connected') status.textContent = 'Operações e estratégias pausadas enquanto o feed IEX reconecta.';
    else if (status && !isMarketConnectionStable()) status.textContent = `Feed IEX reconectado; aguardando ${settings.stableSeconds ?? 60}s de estabilidade para retomar operações.`;
    renderStrategies();
}
function renderHistory() {
    const rows = document.querySelector('[data-history-rows]');
    if (!rows) return;
    const period = Number(document.querySelector('[data-history-period]')?.value ?? 30);
    const symbol = document.querySelector('[data-history-symbol]')?.value ?? 'all';
    const result = document.querySelector('[data-history-result]')?.value ?? 'all';
    const cutoff = Date.now() - period * 86400_000;
    const trades = demoAccount.trades.filter((trade) => Date.parse(trade.placedAt) >= cutoff && (symbol === 'all' || trade.symbol === symbol) && (result === 'all' || trade.status === result)).sort((a, b) => Date.parse(b.placedAt) - Date.parse(a.placedAt));
    const symbolSelect = document.querySelector('[data-history-symbol]');
    if (symbolSelect) {
        const selected = symbolSelect.value;
        const symbols = [...new Set(demoAccount.trades.map((trade) => trade.symbol))].sort();
        symbolSelect.replaceChildren(new Option('Todos', 'all'), ...symbols.map((item) => new Option(item, item)));
        symbolSelect.value = symbols.includes(selected) ? selected : 'all';
    }
    rows.replaceChildren();
    trades.forEach((trade) => {
        const row = document.createElement('tr');
        const resultText = trade.status === 'open' ? 'Aberta' : trade.status === 'pending_quote' ? 'Pendente · aguardando cotação IEX' : `${trade.resultLabel} · ${brlFormatter.format(trade.netBrl ?? 0)}`;
        const values = [new Date(trade.placedAt).toLocaleString('pt-BR'), trade.symbol, trade.side === 'alta' ? 'Alta' : 'Baixa', brlFormatter.format(trade.stakeBrl), `${Number(trade.entryPrice).toFixed(2)} / ${Number.isFinite(Number(trade.exitPrice)) ? Number(trade.exitPrice).toFixed(2) : '—'} USD`, resultText];
        values.forEach((value) => { const cell = document.createElement('td'); cell.textContent = value; row.append(cell); });
        rows.append(row);
    });
    const empty = document.querySelector('[data-history-empty]');
    if (empty) empty.hidden = trades.length > 0;
    const notificationList = document.querySelector('[data-demo-notifications]');
    if (notificationList) {
        notificationList.replaceChildren();
        const notifications = (demoAccount.notifications ?? []).slice().reverse();
        if (!notifications.length) { const emptyNotice = document.createElement('small'); emptyNotice.textContent = 'Nenhuma notificação nos últimos 30 dias.'; notificationList.append(emptyNotice); }
        notifications.forEach((notice) => {
            const row = document.createElement('div'); row.className = 'history-notification';
            const message = document.createElement('strong'); message.textContent = notice.message;
            const time = document.createElement('small'); time.textContent = new Date(notice.createdAt).toLocaleString('pt-BR');
            row.append(message, time); notificationList.append(row);
        });
    }
}

async function refreshClientErrorLog() {
    const list = document.querySelector('[data-error-log-list]');
    if (!list) return;
    try {
        const response = await fetch('/api/trader/client-errors', { headers: { Accept: 'application/json' } });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const payload = await response.json();
        errorLogEntries = Array.isArray(payload.errors) ? payload.errors : [];
    } catch { errorLogEntries = []; }
    list.replaceChildren();
    if (!errorLogEntries.length) {
        const empty = document.createElement('small'); empty.textContent = 'Nenhum erro técnico registrado.'; list.append(empty); return;
    }
    errorLogEntries.slice().reverse().forEach((item) => {
        const row = document.createElement('div'); row.className = 'error-log-row';
        const label = document.createElement('strong'); label.textContent = `${item.component}: ${item.code}`;
        const time = document.createElement('small'); time.textContent = new Date(Number(item.timestamp) * 1000).toLocaleString('pt-BR');
        row.append(label, time); list.append(row);
    });
}

async function refreshDemoFxQuote() {
    if (!demoFxState) return;
    try {
        const response = await fetch('/api/market/fx/usd-brl', { headers: { Accept: 'application/json' } });
        const quote = await response.json();
        if (!response.ok || quote.available !== true || !Number.isFinite(Number(quote.rate))) throw new Error('quote unavailable');
        usdBrlQuote = quote;
        demoFxState.classList.remove('is-warning');
        demoFxState.textContent = `Taxa de referência diária ${quote.source}: US$ 1 = ${Number(quote.rate).toFixed(4)} BRL · efetiva em ${quote.effectiveDate}. Cotação pode ter atraso de até um dia útil.`;
        const setting = document.querySelector('[data-settings-fx-status]');
        if (setting) setting.textContent = `${quote.source} · ${quote.effectiveDate}`;
    } catch {
        usdBrlQuote = null;
        recordClientError('fx_reference_unavailable', 'fx_usd_brl');
        demoFxState.classList.add('is-warning');
        demoFxState.textContent = 'Operações bloqueadas: cotação diária USD/BRL indisponível ou com mais de 96 horas.';
        const setting = document.querySelector('[data-settings-fx-status]');
        if (setting) setting.textContent = 'Cotação indisponível ou vencida';
    }
    renderDemoAccount();
}

async function fetchFreshDemoTrade(symbol) {
    const response = await fetch(`/api/market/iex/trades?symbols=${encodeURIComponent(symbol)}`, { headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error(`Preço IEX indisponível (HTTP ${response.status}).`);
    const payload = await response.json();
    const trade = payload.trades?.[symbol];
    if (!trade || trade.source !== 'IEX' || trade.stale || Date.now() - Date.parse(trade.time) > 30_000 || !Number.isFinite(Number(trade.price))) {
        throw new Error(`Preço IEX de ${symbol} ausente ou com mais de 30 segundos.`);
    }
    return trade;
}

function settleDemoTrade(trade, price, closedAt) {
    if (!['open', 'pending_quote'].includes(trade.status)) return;
    trade.exitPrice = price; trade.settledAt = closedAt;
    if (Math.abs(price - trade.entryPrice) < 1e-8) {
        trade.status = 'tie'; trade.resultLabel = 'Empate'; trade.netBrl = 0; demoAccount.balanceBrl += trade.stakeBrl;
    } else if ((trade.side === 'alta' && price > trade.entryPrice) || (trade.side === 'baixa' && price < trade.entryPrice)) {
        trade.status = 'win'; trade.resultLabel = 'Acerto'; trade.netBrl = trade.stakeBrl * trade.returnPercent / 100;
        demoAccount.balanceBrl += trade.stakeBrl + trade.netBrl;
    } else {
        trade.status = 'loss'; trade.resultLabel = 'Perda'; trade.netBrl = -trade.stakeBrl;
    }
    demoAccount.notifications ??= [];
    demoAccount.notifications.push({ id: crypto.randomUUID?.() ?? `notice-${Date.now()}`, createdAt: new Date().toISOString(), tradeId: trade.id, message: `${trade.symbol} · ${trade.side === 'alta' ? 'Alta' : 'Baixa'} · ${trade.resultLabel} · ${brlFormatter.format(trade.netBrl)}` });
    riskDayBucket(trade.riskDay ?? riskDayKey(new Date(trade.placedAt))).netBrl += trade.netBrl;
}

async function settleExpiredDemoTrades() {
    const dueBySymbol = new Map();
    demoAccount.trades.filter((trade) => ['open', 'pending_quote'].includes(trade.status) && Date.now() >= Date.parse(trade.expiresAt)).forEach((trade) => dueBySymbol.set(trade.symbol, trade));
    for (const [symbol] of dueBySymbol) {
        try {
            const trade = await fetchFreshDemoTrade(symbol);
            const tradeTime = Date.parse(trade.time);
            demoAccount.trades.filter((item) => ['open', 'pending_quote'].includes(item.status) && item.symbol === symbol && Date.now() >= Date.parse(item.expiresAt)).forEach((item) => {
                if (tradeTime >= Date.parse(item.expiresAt)) settleDemoTrade(item, Number(trade.price), trade.time);
                else { item.status = 'pending_quote'; item.pendingReason = 'awaiting_post_expiry_iex_trade'; }
            });
        } catch {
            demoAccount.trades.filter((item) => item.status === 'open' && item.symbol === symbol && Date.now() >= Date.parse(item.expiresAt)).forEach((item) => {
                item.status = 'pending_quote'; item.pendingReason = 'iex_quote_unavailable';
            });
        }
    }
    persistDemoAccount();
}

document.querySelectorAll('[data-demo-side]').forEach((button) => button.addEventListener('click', async () => {
    const status = document.querySelector('[data-demo-operation-status]');
    if (!usdBrlQuote?.available || Date.now() - Date.parse(usdBrlQuote.fetchedAt) > maximumFxAgeMilliseconds) { renderDemoAccount(); return; }
    updateRiskState();
    if (dailyRiskBlocked || !isMarketConnectionStable()) { if (status) status.textContent = 'Operação bloqueada pelo limite diário ou pela estabilidade do feed IEX.'; renderDemoAccount(); return; }
    const stake = Number(document.querySelector('[data-demo-stake]')?.value);
    const duration = Number(document.querySelector('[data-demo-duration]')?.value);
    const returnPercent = Number(document.querySelector('[data-demo-return]')?.value);
    if (!(stake > 0) || stake > demoAccount.maximumStakeBrl || stake > demoAccount.balanceBrl) {
        if (status) status.textContent = `O valor deve ser positivo e não pode exceder ${brlFormatter.format(Math.min(demoAccount.maximumStakeBrl, demoAccount.balanceBrl))}.`;
        return;
    }
    button.disabled = true;
    try {
        const quote = await fetchFreshDemoTrade(selectedSymbol);
        const strategyId = document.querySelector('[data-demo-strategy]')?.value || null;
        updateRiskState();
        if (dailyRiskBlocked || !isMarketConnectionStable()) throw new Error('Limite diário ou feed instável: operação cancelada.');
        const order = { id: crypto.randomUUID?.() ?? `demo-${Date.now()}`, symbol: selectedSymbol, side: button.dataset.demoSide, stakeBrl: Math.round(stake * 100) / 100, durationMinutes: duration, returnPercent: Math.max(0, Math.min(200, returnPercent)), entryPrice: Number(quote.price), entryTime: quote.time, placedAt: new Date().toISOString(), riskDay: riskDayKey(), expiresAt: new Date(Date.parse(quote.time) + duration * 60_000).toISOString(), fxRate: usdBrlQuote.rate, fxEffectiveDate: usdBrlQuote.effectiveDate, fxSource: usdBrlQuote.source, usdNotional: Math.round(stake / usdBrlQuote.rate * 100) / 100, strategyId, status: 'open' };
        demoAccount.balanceBrl = Math.round((demoAccount.balanceBrl - order.stakeBrl) * 100) / 100;
        riskDayBucket(order.riskDay).operations += 1;
        demoAccount.trades.push(order); persistDemoAccount();
        if (status) status.textContent = `${selectedSymbol} · preço IEX ${order.entryPrice.toFixed(2)} USD · valor convertido US$ ${order.usdNotional.toFixed(2)} · vence em ${new Date(order.expiresAt).toLocaleTimeString('pt-BR')}.`;
    } catch (error) {
        if (status) status.textContent = error.message;
        recordClientError('demo_trade_rejected', 'operacao_demo');
    }
    renderDemoAccount();
}));
document.querySelector('[data-demo-return]')?.addEventListener('change', (event) => {
    const value = Math.max(0, Math.min(200, Number(event.target.value) || 0)); event.target.value = String(value);
    demoAccount.payoutPercentBySymbol[selectedSymbol] = value; persistDemoAccount();
});
document.querySelector('[data-demo-maximum-stake]')?.addEventListener('change', (event) => {
    demoAccount.maximumStakeBrl = Math.max(1, Number(event.target.value) || 1); event.target.value = demoAccount.maximumStakeBrl.toFixed(2); persistDemoAccount();
});
['[data-risk-daily-loss]', '[data-risk-daily-count]', '[data-risk-timezone]', '[data-risk-stable-seconds]'].forEach((selector) => document.querySelector(selector)?.addEventListener('change', (event) => {
    const settings = demoAccount.riskSettings ??= { dailyLossLimitBrl: 500, maximumOperationsPerDay: 100, timezone: 'local', stableSeconds: 60 };
    if (selector === '[data-risk-daily-loss]') settings.dailyLossLimitBrl = Math.max(1, Number(event.target.value) || 500);
    if (selector === '[data-risk-daily-count]') settings.maximumOperationsPerDay = Math.max(1, Math.floor(Number(event.target.value) || 100));
    if (selector === '[data-risk-timezone]') settings.timezone = event.target.value;
    if (selector === '[data-risk-stable-seconds]') settings.stableSeconds = Math.max(5, Math.min(600, Number(event.target.value) || 60));
    persistDemoAccount();
}));
document.querySelector('[data-reset-demo-account]')?.addEventListener('click', () => {
    if (demoAccount.trades.some((trade) => trade.status === 'open')) { window.alert('Aguarde as operações abertas serem liquidadas antes de redefinir o saldo.'); return; }
    const chosenBalance = Math.max(0, Number(document.querySelector('[data-demo-balance-input]')?.value) || 0);
    if (!window.confirm(`Redefinir o saldo demo para ${brlFormatter.format(chosenBalance)}? O histórico será mantido.`)) return;
    demoAccount.balanceBrl = chosenBalance; persistDemoAccount();
});
document.querySelector('[data-demo-return]')?.addEventListener('focus', (event) => { event.target.value = String(demoAccount.payoutPercentBySymbol[selectedSymbol] ?? 80); });
['[data-history-symbol]', '[data-history-period]', '[data-history-result]'].forEach((selector) => document.querySelector(selector)?.addEventListener('change', renderHistory));
document.querySelector('[data-clear-history]')?.addEventListener('click', () => {
    if (!window.confirm('Apagar permanentemente o histórico de operações e sinais? Estratégias e configurações serão preservadas.')) return;
    riskDayBucket(riskDayKey());
    demoAccount.trades = []; demoAccount.notifications = []; savedSignals = []; persistDemoAccount(); persistSignals(); renderHistory();
});
document.querySelector('[data-clear-errors]')?.addEventListener('click', async () => {
    if (!window.confirm('Apagar os logs técnicos dos últimos 30 dias?')) return;
    try { const response = await fetch('/api/trader/client-errors', { method: 'DELETE', headers: { Accept: 'application/json' } }); if (response.ok) refreshClientErrorLog(); }
    catch { recordClientError('error_log_clear_failed', 'logs'); }
});
document.querySelector('[data-refresh-market]')?.addEventListener('click', () => {
    if (Date.now() - lastMarketRefreshAt < 5000) { const status = document.querySelector('[data-provider-status]'); if (status) status.textContent = 'Aguarde 5 segundos entre atualizações manuais'; return; }
    lastMarketRefreshAt = Date.now();
    loadLatestTrade(); loadBars(); refreshVisibleMarketPrices(true); loadMarketCatalog();
});
document.querySelector('[data-cancel-market-load]')?.addEventListener('click', () => activeBarAbortController?.abort());
document.querySelector('[data-panel="configuracoes"]')?.addEventListener('click', refreshClientErrorLog);
renderDemoAccount();
renderHistory();
refreshDemoFxQuote();
window.setInterval(refreshDemoFxQuote, 3 * 60 * 60_000);
window.setInterval(settleExpiredDemoTrades, 15_000);

function detectPattern(previous, current, older = null) {
    if (!previous || !current) return null;
    const body = Math.abs(current.close - current.open);
    const range = Math.max(current.high - current.low, 0.000001);
    const upperWick = current.high - Math.max(current.open, current.close);
    const lowerWick = Math.min(current.open, current.close) - current.low;
    if (older && older.close > older.open && previous.close > previous.open && current.close > current.open
        && older.close < previous.close && previous.close < current.close
        && previous.open > older.open && previous.open < older.close
        && current.open > previous.open && current.open < previous.close) return { name: 'Três soldados brancos', direction: 'alta', key: 'three-white-soldiers' };
    if (older && older.close < older.open && previous.close < previous.open && current.close < current.open
        && older.close > previous.close && previous.close > current.close
        && previous.open < older.open && previous.open > older.close
        && current.open < previous.open && current.open > previous.close) return { name: 'Três corvos negros', direction: 'baixa', key: 'three-black-crows' };
    if (previous.close < previous.open && current.close > current.open && current.open <= previous.close && current.close >= previous.open) return { name: 'Engolfo de alta', direction: 'alta', key: 'bullish-engulfing' };
    if (previous.close > previous.open && current.close < current.open && current.open >= previous.close && current.close <= previous.open) return { name: 'Engolfo de baixa', direction: 'baixa', key: 'bearish-engulfing' };
    if (lowerWick >= body * 2 && upperWick <= range * .25 && current.close >= current.open) return { name: 'Martelo', direction: 'alta', key: 'hammer' };
    if (upperWick >= body * 2 && lowerWick <= range * .25 && current.close <= current.open) return { name: 'Estrela cadente', direction: 'baixa', key: 'shooting-star' };
    if (body / range <= .1) return { name: 'Doji · indecisão', direction: current.close >= current.open ? 'alta' : 'baixa', key: 'doji' };
    return null;
}

function signalAt(index, bars, calculated) {
    if (index < 1) return null;
    const pattern = detectPattern(bars[index - 1], bars[index], bars[index - 2] ?? null);
    const rsi = calculated.rsi[index];
    const priorRsi = calculated.rsi[index - 1];
    const histogram = calculated.histogram[index];
    const priorHistogram = calculated.histogram[index - 1];
    const conditions = [];
    if (pattern) conditions.push(pattern.name);
    if (Number.isFinite(rsi) && rsi <= 30) conditions.push(`RSI ${rsi.toFixed(1)} · sobrevenda`);
    if (Number.isFinite(rsi) && rsi >= 70) conditions.push(`RSI ${rsi.toFixed(1)} · sobrecompra`);
    if (Number.isFinite(histogram) && Number.isFinite(priorHistogram) && priorHistogram <= 0 && histogram > 0) conditions.push('Cruzamento MACD para cima');
    if (Number.isFinite(histogram) && Number.isFinite(priorHistogram) && priorHistogram >= 0 && histogram < 0) conditions.push('Cruzamento MACD para baixo');
    if (!conditions.length) return null;
    let direction = pattern?.direction ?? (rsi <= 30 ? 'alta' : (rsi >= 70 ? 'baixa' : (histogram >= 0 ? 'alta' : 'baixa')));
    const conditionCode = `${pattern?.key ?? (rsi <= 30 ? 'rsi-oversold' : rsi >= 70 ? 'rsi-overbought' : 'macd-cross')}-${direction}`;
    return { pattern, conditions, direction, conditionCode };
}

function evaluateSignals(bars) {
    const closed = bars.filter((bar) => !bar.forming && Number.isFinite(Date.parse(bar.time)) && Number.isFinite(Number(bar.close)));
    if (closed.length < 2) return;
    const normalized = closed.map((bar) => ({ ...bar, open: Number(bar.open), high: Number(bar.high), low: Number(bar.low), close: Number(bar.close), volume: Number(bar.volume ?? 0) }));
    const calculated = calculateIndicators(normalized);
    let active = new Set();
    const encountered = [];
    const stats = new Map();
    const pending = [];
    let pendingIndex = 0;
    for (let index = 1; index < normalized.length; index++) {
        while (pendingIndex < pending.length && pending[pendingIndex].index + 5 <= index) {
            const matured = pending[pendingIndex++];
            const bucket = stats.get(matured.conditionCode) ?? { hits: 0, samples: 0 };
            const won = matured.direction === 'alta' ? normalized[index].close > matured.entry : normalized[index].close < matured.entry;
            bucket.hits += Number(won);
            bucket.samples += 1;
            stats.set(matured.conditionCode, bucket);
        }
        const result = signalAt(index, normalized, calculated);
        if (!result) { active = new Set(); continue; }
        const key = `${selectedSymbol}:${result.conditionCode}`;
        if (active.has(key)) continue;
        active = new Set([key]);
        const historical = stats.get(result.conditionCode) ?? { hits: 0, samples: 0 };
        const hitRate = historical.samples ? historical.hits / historical.samples : .5;
        const conditionRatio = result.conditions.length / 3;
        const signal = {
            id: `${selectedSymbol}:${normalized[index].time}:${result.conditionCode}`,
            symbol: selectedSymbol, time: normalized[index].time, direction: result.direction,
            conditions: result.conditions,
            explanation: `${result.pattern ? `${result.pattern.name} confirmado` : 'Condição técnica confirmada'} em candle fechado. ${result.conditions.join('; ')}. A leitura descreve condições do mercado e não prevê o resultado da próxima vela.`,
            confidence: Number((conditionRatio * 50 + hitRate * 50).toFixed(2)), hitRate, backtestSamples: historical.samples,
        };
        encountered.push(signal);
        pending.push({ index, conditionCode: result.conditionCode, direction: result.direction, entry: normalized[index].close });
    }
    const latestTime = normalized.at(-1).time;
    if (evaluatedSymbols.get(selectedSymbol) !== latestTime) {
        const existing = new Set(savedSignals.map((signal) => signal.id));
        encountered.forEach((signal) => { if (!existing.has(signal.id)) savedSignals.push(signal); });
        evaluatedSymbols.set(selectedSymbol, latestTime);
        persistSignals();
    }
}

function strategyIndicators(strategy) {
    return {
        ...defaultIndicatorConfig,
        smaPeriod: Number(strategy.smaPeriod ?? 20),
        rsiPeriod: Number(strategy.rsiPeriod ?? 14),
        bollingerPeriod: Number(strategy.bollingerPeriod ?? 20),
        macdFastPeriod: Number(strategy.macdFast ?? 12),
        macdSlowPeriod: Number(strategy.macdSlow ?? 26),
        macdSignalPeriod: Number(strategy.macdSignal ?? 9),
    };
}

function strategySignalAt(strategy, index, bars, indicators) {
    const candidates = [];
    const conditions = strategy.conditions ?? {};
    if (conditions.rsiEnabled) {
        const value = indicators.rsi[index];
        if (Number.isFinite(value)) {
            const triggered = conditions.rsiDirection === 'overbought' ? value >= Number(conditions.rsiThreshold) : value <= Number(conditions.rsiThreshold);
            if (triggered) candidates.push({ name: `RSI ${value.toFixed(1)}`, direction: conditions.rsiDirection === 'overbought' ? 'baixa' : 'alta' });
        }
    }
    if (conditions.macdEnabled) {
        const previous = indicators.histogram[index - 1];
        const current = indicators.histogram[index];
        const triggered = conditions.macdDirection === 'down'
            ? Number.isFinite(previous) && Number.isFinite(current) && previous >= 0 && current < 0
            : Number.isFinite(previous) && Number.isFinite(current) && previous <= 0 && current > 0;
        if (triggered) candidates.push({ name: conditions.macdDirection === 'down' ? 'MACD cruzou para baixo' : 'MACD cruzou para cima', direction: conditions.macdDirection === 'down' ? 'baixa' : 'alta' });
    }
    if (conditions.patternEnabled) {
        const pattern = detectPattern(bars[index - 1], bars[index], bars[index - 2] ?? null);
        if (pattern?.key === conditions.pattern) candidates.push({ name: pattern.name, direction: pattern.direction });
    }
    const enabledCount = Number(Boolean(conditions.rsiEnabled)) + Number(Boolean(conditions.macdEnabled)) + Number(Boolean(conditions.patternEnabled));
    if (enabledCount === 0 || candidates.length === 0) return null;
    if (strategy.logic === 'all' && candidates.length !== enabledCount) return null;
    const counts = new Map();
    candidates.forEach((candidate) => counts.set(candidate.direction, (counts.get(candidate.direction) ?? 0) + 1));
    if (strategy.logic === 'all' && counts.size > 1) return null;
    const direction = [...counts.entries()].sort((left, right) => right[1] - left[1])[0][0];
    return { direction, conditions: candidates.filter((candidate) => candidate.direction === direction).map((candidate) => candidate.name) };
}

function runStrategyBacktest(strategy, candles = marketBars, intervalMinutes = selectedInterval) {
    const bars = candles.filter((bar) => !bar.forming && ['open', 'high', 'low', 'close'].every((field) => Number.isFinite(Number(bar[field]))) && Number.isFinite(Date.parse(bar.time)))
        .map((bar) => ({ ...bar, open: Number(bar.open), high: Number(bar.high), low: Number(bar.low), close: Number(bar.close), volume: Number(bar.volume ?? 0) }));
    const result = { samples: 0, wins: 0, losses: 0, ties: 0, hitRate: 0, simulatedProfit: 0, maximumLosingStreak: 0, skipped: 0, bars: bars.length, symbol: strategy.symbol, durationMinutes: Number(strategy.duration), returnPercent: Number(strategy.returnPercent ?? 80) };
    if (bars.length < 2) return { ...result, status: 'Sem histórico IEX disponível para o ativo.' };
    const duration = Number(strategy.duration);
    if (![1, 2, 5, 15].includes(duration) || duration % intervalMinutes !== 0) return { ...result, status: `Duração de ${duration} min não pode ser avaliada sem interpolação com candles de ${intervalMinutes} min.` };
    const candlesToHold = duration / intervalMinutes;
    const indicators = calculateIndicators(bars, strategyIndicators(strategy));
    const outcomes = [];
    let losingStreak = 0;
    for (let index = 1; index + candlesToHold < bars.length; index++) {
        const signal = strategySignalAt(strategy, index, bars, indicators);
        if (!signal) continue;
        const entryIndex = index + 1;
        const exitIndex = index + candlesToHold;
        const sessionDate = new Date(bars[index].time).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
        let contiguous = true;
        for (let cursor = index; cursor <= exitIndex; cursor++) {
            if (new Date(bars[cursor].time).toLocaleDateString('en-CA', { timeZone: 'America/New_York' }) !== sessionDate
                || (cursor > index && Date.parse(bars[cursor].time) - Date.parse(bars[cursor - 1].time) !== intervalMinutes * 60_000)) {
                contiguous = false;
                break;
            }
        }
        if (!contiguous) { result.skipped += 1; continue; }
        const entry = bars[entryIndex].open;
        const exit = bars[exitIndex].close;
        const outcome = signal.direction === 'alta' ? Math.sign(exit - entry) : Math.sign(entry - exit);
        result.samples += 1;
        if (outcome > 0) { result.wins += 1; losingStreak = 0; result.simulatedProfit += 100 * result.returnPercent / 100; }
        else if (outcome < 0) { result.losses += 1; losingStreak += 1; result.maximumLosingStreak = Math.max(result.maximumLosingStreak, losingStreak); result.simulatedProfit -= 100; }
        else { result.ties += 1; losingStreak = 0; }
        outcomes.push({ time: bars[index].time, direction: signal.direction, entry, exit, result: outcome, rule: signal.conditions });
    }
    const decisive = result.wins + result.losses;
    result.hitRate = decisive ? (result.wins / decisive) * 100 : 0;
    result.status = result.samples ? `${result.samples} operações avaliadas${result.skipped ? ` · ${result.skipped} janelas descartadas por lacunas/sessão` : ''}.` : 'Nenhum sinal com candles contínuos e resultado observável nesta janela.';
    result.outcomes = outcomes.slice(-300);
    result.ranAt = new Date().toISOString();
    return result;
}

async function fetchStrategyBacktest(strategy) {
    const to = new Date(); const from = new Date(to.getTime() - 30 * 86400_000);
    const query = new URLSearchParams({ symbol: strategy.symbol, interval: '1', from: from.toISOString(), to: to.toISOString() });
    const response = await fetch(`/api/market/iex/bars?${query}`, { headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error(`Não foi possível carregar o backtest de ${strategy.symbol} (HTTP ${response.status}).`);
    const payload = await response.json();
    if (payload.source !== 'IEX' || !Array.isArray(payload.bars)) throw new Error('A fonte do histórico não foi validada como IEX.');
    strategy.backtest = runStrategyBacktest(strategy, payload.bars, 1);
    strategy.updatedAt = new Date().toISOString();
    lastStrategyBacktest.set(strategy.id, `${strategy.symbol}:${payload.bars.at(-1)?.time ?? ''}`);
    return strategyPasses(strategy);
}

function strategyPasses(strategy, backtest = strategy.backtest) {
    return Boolean(backtest?.samples > 0
        && backtest.hitRate >= Number(strategy.minimumWinRate)
        && backtest.simulatedProfit >= Number(strategy.minimumProfit)
        && backtest.maximumLosingStreak <= Number(strategy.maximumLosingStreak));
}

function persistStrategies() {
    try { localStorage.setItem(strategiesStorageKey, JSON.stringify(savedStrategies)); } catch { /* Keep strategies in memory when browser storage is unavailable. */ }
    queueServerStateSync();
    renderStrategies();
    renderDemoAccount();
}

function showStrategyNotice(message, warning = false) {
    const notice = document.querySelector('[data-strategy-notice]');
    if (!notice) return;
    notice.textContent = message;
    notice.classList.toggle('is-warning', warning);
    notice.hidden = false;
}

function renderStrategies() {
    const list = document.querySelector('[data-strategy-list]');
    if (!list) return;
    list.replaceChildren();
    if (!savedStrategies.length) {
        const empty = document.createElement('p'); empty.className = 'strategy-list-empty'; empty.textContent = 'Nenhuma estratégia criada. Escolha um modelo pronto ou comece do zero.'; list.append(empty);
    }
    savedStrategies.forEach((strategy) => {
        const active = Boolean(strategy.active);
        const passing = strategyPasses(strategy);
        const card = document.createElement('article'); card.className = `strategy-card ${active ? 'is-active' : (strategy.backtest?.samples ? '' : 'is-blocked')}`;
        const identity = document.createElement('div');
        const title = document.createElement('h3'); title.textContent = `${strategy.name} · ${strategy.symbol}`;
        const description = document.createElement('p'); description.textContent = strategy.description || `${strategy.logic === 'all' ? 'Todas as' : 'Qualquer'} condição configurada · ${strategy.duration} min`;
        const state = document.createElement('small'); state.textContent = active ? (dailyRiskBlocked || latestMarketConnection.status !== 'connected' ? 'Pausada pelo limite diário ou pelo feed IEX' : 'Ativa em modo demo') : (strategy.backtest?.samples ? (passing ? 'Apta para ativação' : 'Bloqueada pelos critérios mínimos') : (strategy.backtest?.status ?? 'Backtest ainda não executado'));
        identity.append(title, description, state);
        const metrics = document.createElement('div'); metrics.className = 'strategy-metrics';
        const backtest = strategy.backtest;
        if (backtest?.samples) {
            [
                `${backtest.samples} operações`, `Acerto ${backtest.hitRate.toFixed(2)}%`,
                `Resultado ${new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(backtest.simulatedProfit)}`,
                `Máx. sequência ${backtest.maximumLosingStreak}`,
            ].forEach((text) => { const metric = document.createElement('strong'); metric.textContent = text; metrics.append(metric); });
        } else {
            const status = document.createElement('small'); status.textContent = backtest?.status ?? 'Sem backtest'; metrics.append(status);
        }
        const actions = document.createElement('div'); actions.className = 'strategy-card-actions';
        const toggleLabel = document.createElement('label'); toggleLabel.className = 'strategy-toggle';
        const toggle = document.createElement('input'); toggle.type = 'checkbox'; toggle.checked = active; toggle.disabled = !active && !passing; toggle.dataset.strategyToggle = strategy.id;
        toggleLabel.append(toggle, document.createTextNode(active ? 'Ativa' : 'Ativar'));
        const edit = document.createElement('button'); edit.type = 'button'; edit.dataset.editStrategy = strategy.id; edit.textContent = 'Editar';
        const rerun = document.createElement('button'); rerun.type = 'button'; rerun.dataset.runStrategy = strategy.id; rerun.textContent = 'Executar backtest';
        const remove = document.createElement('button'); remove.type = 'button'; remove.dataset.deleteStrategy = strategy.id; remove.textContent = 'Excluir';
        actions.append(toggleLabel, edit, rerun, remove);
        card.append(identity, metrics, actions); list.append(card);
    });
    const activeCount = savedStrategies.filter((strategy) => strategy.active).length;
    const count = document.querySelector('[data-active-strategy-count]');
    const summary = document.querySelector('[data-strategy-summary]');
    if (count) count.textContent = activeCount ? `${activeCount} estratégia${activeCount === 1 ? '' : 's'} ativa${activeCount === 1 ? '' : 's'}` : 'Nenhuma estratégia ativa';
    if (summary) summary.textContent = activeCount ? 'Estratégias habilitadas para operações do modo demo.' : 'Crie regras, faça o backtest e defina os critérios de ativação.';
}

const strategyForm = document.querySelector('[data-strategy-form]');
function openStrategyForm(strategy = null, template = null) {
    if (!strategyForm) return;
    editingStrategyId = strategy?.id ?? null;
    strategyForm.reset();
    strategyForm.hidden = false;
    document.querySelector('[data-strategy-form-title]').textContent = strategy ? 'Editar estratégia' : 'Nova estratégia';
    strategyForm.elements.name.value = strategy?.name ?? '';
    strategyForm.elements.symbol.value = strategy?.symbol ?? selectedSymbol;
    strategyForm.elements.description.value = strategy?.description ?? '';
    const conditions = strategy?.conditions ?? {};
    strategyForm.elements.rsiEnabled.checked = Boolean(conditions.rsiEnabled);
    strategyForm.elements.rsiDirection.value = conditions.rsiDirection ?? 'oversold';
    strategyForm.elements.rsiThreshold.value = conditions.rsiThreshold ?? 30;
    strategyForm.elements.rsiPeriod.value = strategy?.rsiPeriod ?? 14;
    strategyForm.elements.macdEnabled.checked = Boolean(conditions.macdEnabled);
    strategyForm.elements.macdDirection.value = conditions.macdDirection ?? 'up';
    strategyForm.elements.macdFast.value = strategy?.macdFast ?? 12;
    strategyForm.elements.macdSlow.value = strategy?.macdSlow ?? 26;
    strategyForm.elements.patternEnabled.checked = Boolean(conditions.patternEnabled);
    strategyForm.elements.pattern.value = conditions.pattern ?? 'bullish-engulfing';
    strategyForm.elements.logic.value = strategy?.logic ?? 'all';
    strategyForm.elements.minimumWinRate.value = strategy?.minimumWinRate ?? 55;
    strategyForm.elements.minimumProfit.value = strategy?.minimumProfit ?? 0;
    strategyForm.elements.maximumLosingStreak.value = strategy?.maximumLosingStreak ?? 5;
    strategyForm.elements.duration.value = String(strategy?.duration ?? 1);
    strategyForm.elements.returnPercent.value = strategy?.returnPercent ?? 80;
    if (template) {
        const presets = {
            rsi: { name: 'RSI · reversão', description: 'Procura condições de sobrevenda para movimento de alta.', rsiEnabled: true, rsiDirection: 'oversold', patternEnabled: false },
            macd: { name: 'MACD · momentum', description: 'Procura cruzamentos de momentum do MACD.', macdEnabled: true, macdDirection: 'up', patternEnabled: false },
            candles: { name: 'Engolfo de alta', description: 'Procura o padrão de reversão de engolfo de alta.', patternEnabled: true, pattern: 'bullish-engulfing', rsiEnabled: false },
        };
        const preset = presets[template];
        if (preset) {
            strategyForm.elements.name.value = preset.name; strategyForm.elements.description.value = preset.description;
            strategyForm.elements.rsiEnabled.checked = Boolean(preset.rsiEnabled);
            strategyForm.elements.rsiDirection.value = preset.rsiDirection ?? 'oversold';
            strategyForm.elements.macdEnabled.checked = Boolean(preset.macdEnabled);
            strategyForm.elements.macdDirection.value = preset.macdDirection ?? 'up';
            strategyForm.elements.patternEnabled.checked = Boolean(preset.patternEnabled);
            strategyForm.elements.pattern.value = preset.pattern ?? 'bullish-engulfing';
            strategyForm.elements.logic.value = 'all';
        }
    }
    document.querySelector('[data-backtest-status]').textContent = `Backtest será executado com candles fechados de ${strategyForm.elements.symbol.value} (até 30 dias).`;
    strategyForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

async function refreshStrategyBacktests() {
    let changed = false;
    for (const strategy of savedStrategies.filter((item) => item.symbol === selectedSymbol)) {
        const candleTime = marketBars.at(-1)?.time;
        const key = `${strategy.symbol}:${candleTime ?? ''}`;
        if (!candleTime || lastStrategyBacktest.get(strategy.id) === key) continue;
        try {
            await fetchStrategyBacktest(strategy);
            if (strategy.active && !strategyPasses(strategy)) {
                strategy.active = false;
                showStrategyNotice(`${strategy.name} foi desativada: o backtest não atingiu todos os critérios configurados.`, true);
            }
            changed = true;
        } catch { /* Keep the most recent verified backtest when the provider is temporarily unavailable. */ }
    }
    if (changed) persistStrategies();
}

document.querySelector('[data-new-strategy]')?.addEventListener('click', () => openStrategyForm());
document.querySelector('[data-cancel-strategy]')?.addEventListener('click', () => { strategyForm.hidden = true; editingStrategyId = null; });
document.querySelectorAll('[data-strategy-template]').forEach((button) => button.addEventListener('click', () => openStrategyForm(null, button.dataset.strategyTemplate)));
strategyForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = new FormData(strategyForm);
    const strategy = {
        ...(savedStrategies.find((item) => item.id === editingStrategyId) ?? {}),
        id: editingStrategyId ?? (crypto.randomUUID?.() ?? `strategy-${Date.now()}`),
        name: String(data.get('name')).trim(), symbol: String(data.get('symbol')).trim().toUpperCase(), description: String(data.get('description')).trim(),
        conditions: { rsiEnabled: data.has('rsiEnabled'), rsiDirection: data.get('rsiDirection'), rsiThreshold: Number(data.get('rsiThreshold')), macdEnabled: data.has('macdEnabled'), macdDirection: data.get('macdDirection'), patternEnabled: data.has('patternEnabled'), pattern: data.get('pattern') },
        rsiPeriod: Number(data.get('rsiPeriod')), macdFast: Number(data.get('macdFast')), macdSlow: Number(data.get('macdSlow')),
        logic: data.get('logic'), duration: Number(data.get('duration')), minimumWinRate: Number(data.get('minimumWinRate')),
        minimumProfit: Number(data.get('minimumProfit')), maximumLosingStreak: Number(data.get('maximumLosingStreak')),
        returnPercent: Number(data.get('returnPercent')),
    };
    if (!strategy.conditions.rsiEnabled && !strategy.conditions.macdEnabled && !strategy.conditions.patternEnabled) {
        showStrategyNotice('Selecione ao menos uma condição de RSI, MACD ou padrão de vela.', true); return;
    }
    const previous = savedStrategies.find((item) => item.id === strategy.id);
    strategy.active = Boolean(previous?.active);
    const status = document.querySelector('[data-backtest-status]');
    if (status) status.textContent = `Carregando até 30 dias de candles IEX de 1 minuto para ${strategy.symbol}…`;
    try { await fetchStrategyBacktest(strategy); }
    catch (error) { showStrategyNotice(error.message, true); if (status) status.textContent = error.message; return; }
    if (previous) savedStrategies = savedStrategies.map((item) => item.id === strategy.id ? strategy : item);
    else savedStrategies.unshift(strategy);
    persistStrategies();
    strategyForm.hidden = true;
    editingStrategyId = null;
    const result = strategy.backtest;
    showStrategyNotice(result.samples ? `Backtest concluído: ${result.samples} operações, ${result.hitRate.toFixed(2)}% de acerto e resultado simulado de ${new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(result.simulatedProfit)}.` : result.status, !result.samples || !strategyPasses(strategy));
    if (status) status.textContent = result.status;
});
document.querySelector('[data-strategy-list]')?.addEventListener('click', (event) => {
    const edit = event.target.closest('[data-edit-strategy]');
    const rerun = event.target.closest('[data-run-strategy]');
    const remove = event.target.closest('[data-delete-strategy]');
    if (edit) openStrategyForm(savedStrategies.find((item) => item.id === edit.dataset.editStrategy));
    if (rerun) {
        const strategy = savedStrategies.find((item) => item.id === rerun.dataset.runStrategy);
        if (!strategy) return;
        rerun.disabled = true;
        fetchStrategyBacktest(strategy).then(() => { persistStrategies(); showStrategyNotice(strategy.backtest.status, !strategyPasses(strategy)); }).catch((error) => showStrategyNotice(error.message, true)).finally(() => { rerun.disabled = false; });
    }
    if (remove) {
        if (!window.confirm('Excluir esta estratégia e seu último resultado de backtest?')) return;
        savedStrategies = savedStrategies.filter((item) => item.id !== remove.dataset.deleteStrategy); persistStrategies();
    }
});
document.querySelector('[data-strategy-list]')?.addEventListener('change', (event) => {
    const toggle = event.target.closest('[data-strategy-toggle]');
    if (!toggle) return;
    const strategy = savedStrategies.find((item) => item.id === toggle.dataset.strategyToggle);
    if (!strategy) return;
    if (toggle.checked && !strategyPasses(strategy)) {
        toggle.checked = false; showStrategyNotice('A estratégia não atingiu todos os critérios mínimos do backtest.', true); return;
    }
    strategy.active = toggle.checked; persistStrategies();
});
renderStrategies();

document.querySelectorAll('[data-indicator]').forEach((control) => control.addEventListener('change', () => {
    rememberLayout(); indicatorConfig[control.dataset.indicator] = control.checked; saveLayout(); renderCandles();
}));
document.querySelectorAll('[data-indicator-period]').forEach((control) => control.addEventListener('change', () => {
    const period = Math.max(Number(control.min), Math.min(Number(control.max), Number(control.value) || Number(control.min)));
    control.value = period; rememberLayout(); indicatorConfig[`${control.dataset.indicatorPeriod}Period`] = period;
    if (indicatorConfig.macdFastPeriod >= indicatorConfig.macdSlowPeriod) {
        if (control.dataset.indicatorPeriod === 'macdFast') indicatorConfig.macdSlowPeriod = Math.min(100, indicatorConfig.macdFastPeriod + 1);
        else indicatorConfig.macdFastPeriod = Math.max(2, indicatorConfig.macdSlowPeriod - 1);
    }
    syncIndicatorControls(); saveLayout(); renderCandles();
}));
document.querySelector('[data-chart-undo]')?.addEventListener('click', () => {
    const previous = layoutUndoStack.pop(); if (!previous) return;
    applyLayout(previous); saveLayout(); renderCandles();
    document.querySelector('[data-chart-undo]').disabled = layoutUndoStack.length === 0;
});
document.querySelector('[data-chart-reset]')?.addEventListener('click', () => {
    if (!window.confirm(`Restaurar o layout padrão de ${selectedSymbol}?`)) return;
    rememberLayout(); applyLayout({ interval: 1, visibleBarCount: 65, panOffset: 0, indicators: defaultIndicatorConfig }); saveLayout(); loadBars();
});
document.querySelector('[data-signal-symbol]')?.addEventListener('change', renderSignals);
document.querySelector('[data-signal-period]')?.addEventListener('change', renderSignals);
renderSignals();

function renderCandles() {
    if (!chartCanvas || (!marketBars.length && !formingBar) || !chartRegion) return;
    const rsiPanel = document.querySelector('[data-rsi-canvas]')?.parentElement;
    const macdPanel = document.querySelector('[data-macd-canvas]')?.parentElement;
    if (rsiPanel) rsiPanel.hidden = !indicatorConfig.rsi;
    if (macdPanel) macdPanel.hidden = !indicatorConfig.macd;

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

    const completeBars = formingBar ? marketBars.filter((bar) => Date.parse(bar.time) !== Date.parse(formingBar.time)) : marketBars;
    const allVisibleBars = [...completeBars, ...(formingBar ? [formingBar] : [])];
    panOffset = Math.min(panOffset, Math.max(0, allVisibleBars.length - 1));
    const end = Math.max(0, allVisibleBars.length - panOffset);
    const start = Math.max(0, end - visibleBarCount);
    const visible = allVisibleBars.slice(start, end);
    if (!visible.length) return;
    const allIndicators = calculateIndicators(completeBars);
    const indicatorByTime = new Map(completeBars.map((bar, index) => [Date.parse(bar.time), index]));
    const visibleSma = visible.map((bar) => allIndicators.sma[indicatorByTime.get(Date.parse(bar.time))]);
    const visibleBasis = visible.map((bar) => allIndicators.basis[indicatorByTime.get(Date.parse(bar.time))]);
    const visibleUpper = visible.map((bar) => allIndicators.upper[indicatorByTime.get(Date.parse(bar.time))]);
    const visibleLower = visible.map((bar) => allIndicators.lower[indicatorByTime.get(Date.parse(bar.time))]);
    const top = 24;
    const bottom = height - 76;
    const volumeTop = height - 60;
    const volumeBottom = height - 25;
    const right = width - 49;
    const left = 12;
    const plotHeight = bottom - top;
    const lowValues = visible.map((bar) => bar.low).concat(indicatorConfig.bollinger ? visibleLower.filter(Number.isFinite) : []);
    const highValues = visible.map((bar) => bar.high).concat(indicatorConfig.bollinger ? visibleUpper.filter(Number.isFinite) : []);
    const min = Math.min(...lowValues);
    const max = Math.max(...highValues);
    const range = Math.max(max - min, Math.abs(max) * 0.0001, 0.01);
    const y = (price) => top + ((max - price) / range) * plotHeight;
    const slotWidth = (right - left) / visible.length;
    const bodyWidth = Math.max(2, Math.min(9, slotWidth * 0.68));

    const xFor = (index) => left + (index + 0.5) * slotWidth;

    context.font = '10px Inter, system-ui, sans-serif';
    context.textAlign = 'left';
    context.fillStyle = '#6f7c88';
    const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 });
    for (let index = 0; index < 5; index++) {
        const price = max - (range * index) / 4;
        const lineY = top + (plotHeight * index) / 4;
        context.fillText(currency.format(price), right + 7, lineY + 3);
    }

    const maximumVolume = Math.max(...visible.map((bar) => Number(bar.volume) || 0), 1);
    visible.forEach((bar, index) => {
        const volume = Number(bar.volume) || 0;
        const barHeight = (volume / maximumVolume) * (volumeBottom - volumeTop);
        context.fillStyle = bar.close >= bar.open ? 'rgba(113,217,169,.35)' : 'rgba(239,121,130,.35)';
        context.fillRect(xFor(index) - bodyWidth / 2, volumeBottom - barHeight, bodyWidth, barHeight);
        if (index > 0) {
            const gap = Date.parse(bar.time) - Date.parse(visible[index - 1].time);
            if (gap > selectedInterval * 60_000 * 1.5) {
                const gapX = xFor(index) - slotWidth / 2;
                context.strokeStyle = 'rgba(231,189,104,.75)'; context.setLineDash([2, 3]);
                context.beginPath(); context.moveTo(gapX, top); context.lineTo(gapX, volumeBottom); context.stroke(); context.setLineDash([]);
            }
        }
    });

    if (indicatorConfig.bollinger) {
        drawSeries(context, visibleUpper, xFor, y, 'rgba(141,172,246,.85)', 1, [4, 3]);
        drawSeries(context, visibleBasis, xFor, y, 'rgba(141,172,246,.48)', 1, [2, 3]);
        drawSeries(context, visibleLower, xFor, y, 'rgba(141,172,246,.85)', 1, [4, 3]);
    }
    if (indicatorConfig.sma) drawSeries(context, visibleSma, xFor, y, '#e5bd69', 1.5);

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
    context.textAlign = 'left';
    context.fillText('VOL', left, volumeTop - 4);
    context.fillStyle = '#6f7c88';
    context.textAlign = 'center';
    for (let index = 0; index < 4; index++) {
        const barIndex = Math.floor((visible.length - 1) * index / 3);
        context.fillText(formatET(visible[barIndex].time), left + (barIndex + 0.5) * slotWidth, height - 9);
    }

    const visibleRsi = visible.map((bar) => allIndicators.rsi[indicatorByTime.get(Date.parse(bar.time))]);
    const visibleMacd = visible.map((bar) => allIndicators.macd[indicatorByTime.get(Date.parse(bar.time))]);
    const visibleMacdSignal = visible.map((bar) => allIndicators.macdSignal[indicatorByTime.get(Date.parse(bar.time))]);
    if (indicatorConfig.rsi) {
        drawIndicatorPanel(document.querySelector('[data-rsi-canvas]'), [visibleRsi], [30, 70]);
        const value = visibleRsi.at(-1); document.querySelector('[data-rsi-value]').textContent = Number.isFinite(value) ? value.toFixed(2) : 'Aguardando histórico';
    }
    if (indicatorConfig.macd) {
        drawIndicatorPanel(document.querySelector('[data-macd-canvas]'), [visibleMacd, visibleMacdSignal]);
        const value = visibleMacd.at(-1); const signal = visibleMacdSignal.at(-1);
        document.querySelector('[data-macd-value]').textContent = Number.isFinite(value) && Number.isFinite(signal) ? `MACD ${value.toFixed(4)} · sinal ${signal.toFixed(4)}` : 'Aguardando histórico';
    }
}

async function loadBars() {
    if (!chartCanvas || !chartEmptyState) return;

    const requestId = ++barsRequestId;
    activeBarAbortController?.abort();
    activeBarAbortController = new AbortController();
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
        const response = await fetch(`/api/market/iex/bars?${query}`, { headers: { Accept: 'application/json' }, signal: activeBarAbortController.signal });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const payload = await response.json();
        if (requestId !== barsRequestId) return;
        if (payload.source !== 'IEX') throw new Error('Unverified market data source');
        marketBars = Array.isArray(payload.bars) ? payload.bars : [];
        const previousFormingBar = formingBar;
        const activeExchange = selectedExchange;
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
        evaluateSignals(marketBars);
        refreshStrategyBacktests();
        const footer = document.querySelector('[data-chart-footer-state]');
        const updated = document.querySelector('[data-chart-updated]');
        const latestTime = Date.parse(formingBar?.time ?? marketBars.at(-1)?.time ?? '');
        const sessionOpenNow = marketSessionByExchange[selectedExchange] === 'open';
        const delayed = sessionOpenNow && Number.isFinite(latestTime) && Date.now() - latestTime > selectedInterval * 120_000;
        const hasGaps = marketBars.some((bar, index) => index > 0 && Date.parse(bar.time) - Date.parse(marketBars[index - 1].time) > selectedInterval * 90_000);
        if (footer) footer.textContent = `${marketBars.length + Number(Boolean(formingBar))} candles · origem IEX${formingBar ? ' · vela em formação' : ''}${delayed ? ' · dados atrasados' : ''}${hasGaps ? ' · lacunas sem negociação' : ''}`;
        document.querySelector('[data-chart-footer-dot]')?.classList.toggle('is-live', Boolean(formingBar));
        const latestVisibleTime = formingBar?.time ?? marketBars[marketBars.length - 1]?.time;
        if (updated && latestVisibleTime) updated.textContent = `Última vela ${formatET(latestVisibleTime)} ET`;
        renderCandles();
    } catch (error) {
        if (requestId !== barsRequestId) return;
        if (error?.name === 'AbortError') return;
        recordClientError('market_bars_unavailable', 'candles');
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
        if (trade && !trade.stale && trade.source === 'IEX') {
            if (latestMarketConnection.status !== 'connected') marketConnectionStableSince = Date.now();
            latestMarketConnection = { status: 'connected', lastDataAt: trade.time };
        } else {
            latestMarketConnection = { status: 'stale', lastDataAt: trade?.time ?? null };
            marketConnectionStableSince = null;
        }
        updateConnectionSummary();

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
        latestMarketConnection = { status: 'disconnected', lastDataAt: latestMarketConnection.lastDataAt };
        marketConnectionStableSince = null;
        updateConnectionSummary();
        recordClientError('latest_trade_unavailable', 'feed_iex');
        if (status) status.textContent = 'Alpaca IEX indisponível';
        dot?.classList.remove('is-live');
        price.textContent = '—';
        state.textContent = 'Aguardando conexão com IEX';
    }
}

function updateConnectionSummary() {
    const setting = document.querySelector('[data-settings-connection]');
    const age = latestMarketConnection.lastDataAt ? Math.max(0, Math.floor((Date.now() - Date.parse(latestMarketConnection.lastDataAt)) / 1000)) : null;
    const label = latestMarketConnection.status === 'connected' ? `Conectado · último dado há ${age ?? 0}s` : latestMarketConnection.status === 'stale' ? `Atrasado · último dado há ${age ?? '—'}s` : 'Desconectado · tentando reconectar';
    if (setting) setting.textContent = label;
    const status = document.querySelector('[data-provider-status]');
    if (status && latestMarketConnection.status === 'disconnected') status.textContent = 'Alpaca IEX reconectando';
    updateRiskState(); renderDemoAccount();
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

async function refreshVisibleMarketPrices(force = false) {
    const list = document.querySelector('[data-assets-list]');
    if (!list || !marketCatalog) return;
    if (!force && Date.now() - lastMarketQuoteRefreshAt < 20_000) return;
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
                    queueServerStateSync();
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
        recordClientError('market_catalog_unavailable', 'catalogo_iex');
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
            queueServerStateSync();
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
    applyLayout(layoutFor(selectedSymbol));
    syncIndicatorControls();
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
        const nextInterval = Number(button.dataset.interval);
        if (nextInterval === selectedInterval) return;
        rememberLayout();
        selectedInterval = nextInterval;
        saveLayout();
        loadBars();
    });
});

const chartPointers = new Map();
let dragStartX = 0;
let dragStartOffset = 0;
let pinchStartDistance = 0;
let pinchStartCount = visibleBarCount;
function pointerDistance() {
    const points = [...chartPointers.values()];
    if (points.length < 2) return 0;
    return Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
}
chartRegion?.addEventListener('pointerdown', (event) => {
    chartRegion.setPointerCapture(event.pointerId);
    if (chartPointers.size === 0) rememberLayout();
    chartPointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (chartPointers.size === 1) { dragStartX = event.clientX; dragStartOffset = panOffset; }
    else if (chartPointers.size === 2) { pinchStartDistance = pointerDistance(); pinchStartCount = visibleBarCount; }
});
chartRegion?.addEventListener('pointermove', (event) => {
    if (!chartPointers.has(event.pointerId)) return;
    chartPointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (chartPointers.size >= 2 && pinchStartDistance > 0) {
        const nextCount = Math.round(pinchStartCount * pinchStartDistance / Math.max(pointerDistance(), 20));
        visibleBarCount = Math.max(20, Math.min(250, nextCount));
        renderCandles();
    } else if (chartPointers.size === 1) {
        const slot = chartRegion.clientWidth / visibleBarCount;
        panOffset = Math.max(0, Math.min(Math.max(marketBars.length - 20, 0), dragStartOffset + Math.round((dragStartX - event.clientX) / Math.max(slot, 1))));
        renderCandles();
    }
});
function finishChartPointer(event) {
    if (!chartPointers.has(event.pointerId)) return;
    chartPointers.delete(event.pointerId);
    if (!chartPointers.size) { pinchStartDistance = 0; saveLayout(); }
    else if (chartPointers.size === 1) { const point = [...chartPointers.values()][0]; dragStartX = point.x; dragStartOffset = panOffset; }
}
chartRegion?.addEventListener('pointerup', finishChartPointer);
chartRegion?.addEventListener('pointercancel', finishChartPointer);
chartRegion?.addEventListener('wheel', (event) => {
    event.preventDefault(); rememberLayout();
    visibleBarCount = Math.max(20, Math.min(250, visibleBarCount + (event.deltaY > 0 ? 8 : -8)));
    saveLayout(); renderCandles();
}, { passive: false });
chartRegion?.addEventListener('dblclick', () => { panOffset = 0; renderCandles(); });
chartRegion?.style.setProperty('touch-action', 'none');
chartRegion?.style.setProperty('cursor', 'grab');
document.querySelector('[data-interval="'+selectedInterval+'"]')?.classList.add('is-selected');

async function startTrader() {
    await hydrateServerState();
    syncIndicatorControls();
    renderHistory(); renderDemoAccount(); renderSignals(); renderStrategies();
    loadBars(); loadLatestTrade(); loadMarketCatalog(); refreshClientErrorLog();
    window.setInterval(loadLatestTrade, 15_000);
    window.setInterval(loadBars, 15_000);
    window.setInterval(updateChartCountdown, 1000);
    window.setInterval(refreshVisibleMarketPrices, 30_000);
    window.setInterval(loadMarketCatalog, 3 * 60 * 60 * 1000);
    window.setInterval(() => { if (serverStateReady) hydrateServerState(); }, 30_000);
}
startTrader();
if (chartCanvas && 'ResizeObserver' in window) new ResizeObserver(renderCandles).observe(chartCanvas);

const initialPanel = location.hash.slice(1);
if (pageNames[initialPanel]) showPanel(initialPanel);
