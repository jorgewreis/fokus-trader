import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import WebSocket from 'ws';
import { HttpsProxyAgent } from 'https-proxy-agent';

const root = process.cwd();
const envFile = resolve(root, '.env');
const fileEnv = new Map();

try {
    for (const line of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
        const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
        if (match) fileEnv.set(match[1], match[2].replace(/^['"]|['"]$/g, ''));
    }
} catch {
    // Production can inject the same settings through the process environment.
}

const setting = (name, fallback = '') => process.env[name] || fileEnv.get(name) || fallback;
const key = setting('APCA_API_KEY_ID');
const secret = setting('APCA_API_SECRET_KEY');
const symbols = [...new Set((process.argv[2] || setting('ALPACA_WATCHLIST', 'AAPL'))
    .split(',').map((symbol) => symbol.trim().toUpperCase()).filter(Boolean))];
const outputPath = resolve(root, 'storage/app/private/alpaca-iex-stream.json');
const proxyUrl = process.env.HTTPS_PROXY || process.env.https_proxy || process.env.HTTP_PROXY || process.env.http_proxy;
const webSocketOptions = proxyUrl ? { agent: new HttpsProxyAgent(proxyUrl) } : {};

if (!key || !secret) {
    process.stderr.write('Configure APCA_API_KEY_ID and APCA_API_SECRET_KEY in the server environment.\n');
    process.exit(1);
}

if (symbols.length === 0 || symbols.length > 30 || symbols.some((symbol) => !/^[A-Z0-9][A-Z0-9.-]{0,14}$/.test(symbol))) {
    process.stderr.write('Provide 1 to 30 valid symbols (for example: AAPL,MSFT).\n');
    process.exit(1);
}

mkdirSync(dirname(outputPath), { recursive: true });

let socket;
let reconnectDelay = 1000;
let reconnectTimer;
let flushTimer;
let stopping = false;
const snapshot = {
    source: 'IEX',
    status: 'connecting',
    symbols,
    connectedAt: null,
    receivedAt: null,
    latestTrades: {},
    latestBars: {},
    currentCandles: {},
};
const lastProcessedTradeKeys = new Map();
const processedTradeKeys = new Map();

function regularSessionMinute(timestamp) {
    const date = new Date(timestamp);
    const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: 'America/New_York', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(date);
    const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
    const minuteOfDay = Number(values.hour) * 60 + Number(values.minute);
    if (!['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].includes(values.weekday) || minuteOfDay < 570 || minuteOfDay >= 960) return null;
    return new Date(Math.floor(date.getTime() / 60_000) * 60_000).toISOString();
}

const isCurrentOrNewerEvent = (incomingTime, currentTime) => {
    const incoming = Date.parse(incomingTime);
    return Number.isFinite(incoming) && (!currentTime || incoming >= Date.parse(currentTime));
};

function persist() {
    const tempPath = `${outputPath}.tmp`;
    writeFileSync(tempPath, JSON.stringify(snapshot));
    renameSync(tempPath, outputPath);
}

function log(message) {
    process.stdout.write(`[alpaca-iex] ${message}\n`);
}

function scheduleReconnect() {
    if (stopping || reconnectTimer) return;
    snapshot.status = 'reconnecting';
    snapshot.currentCandles = {};
    lastProcessedTradeKeys.clear();
    processedTradeKeys.clear();
    persist();
    reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        connect();
    }, reconnectDelay);
    reconnectDelay = Math.min(reconnectDelay * 2, 30_000);
}

function connect() {
    snapshot.status = 'connecting';
    persist();
    socket = new WebSocket('wss://stream.data.alpaca.markets/v2/iex', webSocketOptions);

    socket.addEventListener('open', () => {
        socket.send(JSON.stringify({ action: 'auth', key, secret }));
    });

    socket.addEventListener('message', (message) => {
        let events;
        try {
            events = JSON.parse(message.data);
        } catch {
            log('ignored a message that was not valid JSON');
            return;
        }

        if (!Array.isArray(events)) return;
        for (const event of events) {
            if (event?.T === 'success' && event.msg === 'authenticated') {
                snapshot.status = 'subscribing';
                socket.send(JSON.stringify({ action: 'subscribe', trades: symbols, bars: symbols }));
                log(`authenticated; requesting ${symbols.length} IEX trade/bar subscription(s)`);
                persist();
                continue;
            }

            if (event?.T === 'error') {
                snapshot.status = 'unavailable';
                log(`provider error code=${event.code ?? 'unknown'}`);
                persist();
                socket.close(4000, 'provider rejected IEX stream request');
                continue;
            }

            if (event?.T === 'subscription') {
                const tradeSubscriptions = Array.isArray(event.trades) ? event.trades : [];
                const barSubscriptions = Array.isArray(event.bars) ? event.bars : [];
                const subscriptionsConfirmed = symbols.every((symbol) => tradeSubscriptions.includes(symbol) && barSubscriptions.includes(symbol));
                snapshot.status = subscriptionsConfirmed ? 'connected' : 'unavailable';
                if (subscriptionsConfirmed) {
                    snapshot.connectedAt = new Date().toISOString();
                    reconnectDelay = 1000;
                    log(`subscription confirmed for ${symbols.length} IEX symbol(s)`);
                } else {
                    log('provider did not confirm every requested IEX subscription');
                }
                persist();
                continue;
            }

            if (event?.T === 't' && typeof event.S === 'string' && symbols.includes(event.S)
                && typeof event.t === 'string' && Number.isFinite(Number(event.p)) && Number.isFinite(Number(event.s))
                && isCurrentOrNewerEvent(event.t, snapshot.latestTrades[event.S]?.time)) {
                snapshot.latestTrades[event.S] = {
                    price: event.p,
                    size: event.s,
                    time: event.t,
                    source: 'IEX',
                    exchangeCode: event.x ?? '',
                };
                const tradeKey = String(event.i ?? `${event.t}|${event.x ?? ''}|${event.p}|${event.s}`);
                const currentCandle = snapshot.currentCandles[event.S];
                const minuteTime = regularSessionMinute(event.t);
                const seenTrades = processedTradeKeys.get(event.S) ?? new Set();
                const duplicateTrade = seenTrades.has(tradeKey);
                if (!duplicateTrade) {
                    seenTrades.add(tradeKey);
                    if (seenTrades.size > 1000) seenTrades.delete(seenTrades.values().next().value);
                    processedTradeKeys.set(event.S, seenTrades);
                }
                if (minuteTime && !duplicateTrade && lastProcessedTradeKeys.get(event.S) !== tradeKey
                    && (!currentCandle || minuteTime >= currentCandle.time)) {
                    const price = Number(event.p);
                    const size = Number(event.s);
                    if (!currentCandle || minuteTime > currentCandle.time) {
                        snapshot.currentCandles[event.S] = {
                            time: minuteTime, open: price, high: price, low: price, close: price,
                            volume: size, source: 'IEX', forming: true,
                            complete: Date.parse(snapshot.connectedAt) <= Date.parse(minuteTime),
                            lastTradeTime: event.t,
                        };
                    } else {
                        currentCandle.high = Math.max(currentCandle.high, price);
                        currentCandle.low = Math.min(currentCandle.low, price);
                        currentCandle.close = price;
                        currentCandle.volume += size;
                        currentCandle.lastTradeTime = event.t;
                    }
                    lastProcessedTradeKeys.set(event.S, tradeKey);
                }
                snapshot.receivedAt = new Date().toISOString();
            }

            if ((event?.T === 'b' || event?.T === 'u') && typeof event.S === 'string' && symbols.includes(event.S)
                && typeof event.t === 'string'
                && ['o', 'h', 'l', 'c', 'v'].every((key) => Number.isFinite(Number(event[key])))
                && isCurrentOrNewerEvent(event.t, snapshot.latestBars[event.S]?.time)) {
                snapshot.latestBars[event.S] = {
                    time: event.t,
                    open: event.o,
                    high: event.h,
                    low: event.l,
                    close: event.c,
                    volume: event.v,
                    source: 'IEX',
                };
                snapshot.receivedAt = new Date().toISOString();
            }
        }
    });

    socket.addEventListener('close', () => {
        log('stream closed; reconnecting');
        scheduleReconnect();
    });

    socket.addEventListener('error', () => {
        log('stream connection error');
    });
}

function stop() {
    stopping = true;
    snapshot.status = 'stopped';
    persist();
    clearInterval(flushTimer);
    if (reconnectTimer) clearTimeout(reconnectTimer);
    if (socket && socket.readyState < WebSocket.CLOSING) socket.close();
    process.exit(0);
}

flushTimer = setInterval(persist, 1000);
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
persist();
connect();
