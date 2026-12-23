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
function updateMarketClock() {
    if (!clock) return;
    clock.textContent = `${new Intl.DateTimeFormat('pt-BR', {
        timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit', hour12: false,
    }).format(new Date())} ET`;
}
updateMarketClock();
window.setInterval(updateMarketClock, 30_000);

const initialPanel = location.hash.slice(1);
if (pageNames[initialPanel]) showPanel(initialPanel);
