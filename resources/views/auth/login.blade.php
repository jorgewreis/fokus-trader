@extends('auth.layout')
@section('title', 'Entrar')
@section('content')
<h1>Entrar no Fokus Trader</h1><p>Acesse sua conta pessoal para continuar.</p>
@if (session('status')) <p class="message" role="status">{{ session('status') }}</p> @endif
@if ($errors->any()) <p class="error" role="alert">{{ $errors->first() }}</p> @endif
<form method="post" action="{{ route('login.store') }}">@csrf<div class="fields"><label>E-mail<input type="email" name="email" autocomplete="username" value="{{ old('email') }}" required autofocus></label><label>Senha<input type="password" name="password" autocomplete="current-password" required></label></div><button class="button">Entrar</button></form>
<div class="links"><a href="{{ route('password.request') }}">Esqueci a senha</a>@if ($registrationOpen)<a href="{{ route('register') }}">Criar conta inicial</a>@endif</div>
@endsection
