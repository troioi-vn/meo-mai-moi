<!doctype html>
<html lang="{{ app()->getLocale() }}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <title>Meo Mai Moi</title>
    <style>body{font:1.1rem/1.6 system-ui;max-width:26rem;margin:15vh auto;padding:1.5rem;color-scheme:light dark}</style>
</head>
<body>
    <h1>Meo Mai Moi</h1>
    <p>{{ __($failed ? 'signin.failed' : 'signin.return') }}</p>
</body>
</html>
