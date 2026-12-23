@extends('auth.layout')
@section('title', 'Recuperar senha')
@section('content')
<h1>Recuperar senha</h1><p>Enviaremos um link para o e-mail da conta.</p>@if (session('status')) <p class="message" role="status">{{ session('status') }}</p> @endif @if ($errors->any()) <p class="error" role="alert">{{ $errors->first() }}</p> @endif
<form method="post" action="{{ route('password.email') }}">@csrf<div class="fields"><label>E-mail<input type="email" name="email" autocomplete="email" value="{{ old('email') }}" required></label></div><button class="button">Enviar link</button></form><div class="links"><a href="{{ route('login') }}">Voltar ao login</a></div>
@endsection
