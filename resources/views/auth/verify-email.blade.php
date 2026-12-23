@extends('auth.layout')
@section('title', 'Confirmar e-mail')
@section('content')
<h1>Confirme seu e-mail</h1><p>Abra o link enviado para {{ auth()->user()->email }} para ativar a conta.</p>@if (session('status'))<p class="message" role="status">{{ session('status') }}</p>@endif<form method="post" action="{{ route('verification.send') }}">@csrf<button class="button">Enviar confirmação novamente</button></form><div class="links"><form method="post" action="{{ route('logout') }}">@csrf<button type="submit" style="background:none;border:0;color:#90e6c1;font:inherit">Sair</button></form></div>
@endsection
