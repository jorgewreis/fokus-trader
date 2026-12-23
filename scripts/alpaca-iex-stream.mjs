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
                snapshot.status = 'connected';
                snapshot.connectedAt = new Date().toISOString();
                reconnectDelay = 1000;
                socket.send(JSON.stringify({ action: 'subscribe', trades: symbols, bars: symbols }));
                log(`authenticated; subscribed to ${symbols.length} IEX symbol(s)`);
                persist();
                continue;
            }

            if (event?.T === 'error') {
                snapshot.status = 'unavailable';
                log(`provider error code=${event.code ?? 'unknown'}`);
                persist();
                continue;
            }

            if (event?.T === 't' && typeof event.S === 'string') {
                snapshot.latestTrades[event.S] = {
                    price: event.p,
                    size: event.s,
                    time: event.t,
                    source: 'IEX',
                    exchangeCode: event.x ?? '',
                };
                snapshot.receivedAt = new Date().toISOString();
            }

            if ((event?.T === 'b' || event?.T === 'u') && typeof event.S === 'string') {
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
