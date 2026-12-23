<!doctype html>
<html lang="pt-BR">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="theme-color" content="#090c11">
    <script>
        (() => {
            const root = document.documentElement;
            const saved = localStorage.getItem('fokus-trader-accessibility') || '{}';
            let preferences = {};
            try { preferences = JSON.parse(saved); } catch {}
            const theme = preferences.theme || 'system';
            const systemDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? true;
            root.dataset.theme = theme === 'system' ? (systemDark ? 'dark' : 'light') : theme;
            root.dataset.textSize = preferences.textSize || 'medium';
            root.dataset.contrast = preferences.contrast || 'default';
        })();
    </script>
    <title>{{ $title ?? 'Fokus Trader' }} · Fokus Trader</title>
    @vite(['resources/css/app.css', 'resources/js/app.js'])
</head>
<body>
    @yield('content')
</body>
</html>
