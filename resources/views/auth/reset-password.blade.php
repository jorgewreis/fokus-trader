@extends('auth.layout')
@section('title', 'Nova senha')
@section('content')
<h1>Definir nova senha</h1>@if ($errors->any()) <p class="error" role="alert">{{ $errors->first() }}</p> @endif
<form method="post" action="{{ route('password.update') }}">@csrf<input type="hidden" name="token" value="{{ $token }}"><div class="fields"><label>E-mail<input type="email" name="email" value="{{ old('email', $email) }}" required></label><label>Nova senha (12+ caracteres, maiúscula, minúscula e número)<input type="password" name="password" autocomplete="new-password" minlength="12" required></label><label>Confirmar senha<input type="password" name="password_confirmation" autocomplete="new-password" required></label></div><button class="button">Salvar senha</button></form>
@endsection
