@extends('auth.layout')
@section('title', 'Criar conta')
@section('content')
<h1>Criar sua conta</h1><p>O cadastro inicial fica disponível uma vez. Depois de criar a conta, confirme o e-mail para entrar.</p>
@if ($errors->any()) <p class="error" role="alert">{{ $errors->first() }}</p> @endif
<form method="post" action="{{ route('register.store') }}">@csrf<div class="fields"><label>Nome<input name="name" autocomplete="name" value="{{ old('name') }}" maxlength="100" required></label><label>E-mail<input type="email" name="email" autocomplete="email" value="{{ old('email') }}" required></label><label>Senha (12+ caracteres, maiúscula, minúscula e número)<input type="password" name="password" autocomplete="new-password" minlength="12" required></label><label>Confirmar senha<input type="password" name="password_confirmation" autocomplete="new-password" required></label></div><button class="button">Criar conta</button></form><div class="links"><a href="{{ route('login') }}">Voltar ao login</a></div>
@endsection
