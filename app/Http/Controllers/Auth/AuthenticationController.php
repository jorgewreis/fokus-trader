<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Auth\Events\Registered;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password as PasswordRule;

class AuthenticationController extends Controller
{
    public function loginForm()
    {
        return view('auth.login', ['registrationOpen' => ! User::query()->exists()]);
    }

    public function registerForm()
    {
        abort_if(User::query()->exists(), 404);

        return view('auth.register');
    }

    public function register(Request $request)
    {
        abort_if(User::query()->exists(), 404);
        $data = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'email' => ['required', 'email:rfc,dns', 'max:255', 'unique:users,email'],
            'password' => ['required', 'confirmed', PasswordRule::min(12)->letters()->mixedCase()->numbers()],
        ]);

        $user = User::create(['name' => $data['name'], 'email' => Str::lower($data['email']), 'password' => Hash::make($data['password'])]);
        event(new Registered($user));

        return redirect()->route('login')->with('status', 'Confira seu e-mail e confirme o endereço antes de entrar.');
    }

    public function login(Request $request)
    {
        $data = $request->validate(['email' => ['required', 'email'], 'password' => ['required', 'string']]);
        $key = 'trader-login:'.Str::lower($data['email']).'|'.$request->ip();
        if (\Illuminate\Support\Facades\RateLimiter::tooManyAttempts($key, 5)) {
            return back()->withErrors(['email' => 'Muitas tentativas. Aguarde 15 minutos e tente novamente.'])->onlyInput('email');
        }

        if (! Auth::attempt(['email' => Str::lower($data['email']), 'password' => $data['password']]) || ! $request->user()?->hasVerifiedEmail()) {
            Auth::logout();
            \Illuminate\Support\Facades\RateLimiter::hit($key, 900);
            return back()->withErrors(['email' => 'Credenciais incorretas ou e-mail ainda não confirmado.'])->onlyInput('email');
        }

        \Illuminate\Support\Facades\RateLimiter::clear($key);
        $request->session()->regenerate();
        $request->session()->put('trader_authenticated_at', now()->timestamp);
        $this->enforceSessionLimit($request->user()->id, $request->session()->getId());

        return redirect()->intended('/');
    }

    public function logout(Request $request)
    {
        Auth::logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return redirect()->route('login');
    }

    public function sessions(Request $request)
    {
        $cutoff = now()->subHours(24)->timestamp;
        $sessions = DB::table('sessions')->where('user_id', $request->user()->id)->where('last_activity', '>=', $cutoff)->orderByDesc('last_activity')->get(['id', 'ip_address', 'user_agent', 'last_activity']);

        return view('auth.sessions', ['sessions' => $sessions, 'currentSessionId' => $request->session()->getId()]);
    }

    public function revokeSession(Request $request, string $sessionId)
    {
        abort_if($sessionId === $request->session()->getId(), 422, 'Use sair para encerrar a sessão atual.');
        DB::table('sessions')->where('user_id', $request->user()->id)->where('id', $sessionId)->delete();

        return back()->with('status', 'Sessão encerrada.');
    }

    public function forgotForm()
    {
        return view('auth.forgot-password');
    }

    public function sendResetLink(Request $request)
    {
        $request->validate(['email' => ['required', 'email']]);
        $status = Password::sendResetLink(['email' => Str::lower($request->input('email'))]);

        return back()->with('status', $status === Password::RESET_LINK_SENT ? 'Enviamos um link de recuperação para o endereço informado.' : 'Não foi possível enviar o link. Confira o endereço e tente novamente.');
    }

    public function resetForm(Request $request, string $token)
    {
        return view('auth.reset-password', ['token' => $token, 'email' => $request->query('email')]);
    }

    public function resetPassword(Request $request)
    {
        $data = $request->validate([
            'token' => ['required'], 'email' => ['required', 'email'],
            'password' => ['required', 'confirmed', PasswordRule::min(12)->letters()->mixedCase()->numbers()],
        ]);
        $status = Password::reset($data, function (User $user, string $password) {
            $user->forceFill(['password' => Hash::make($password), 'remember_token' => Str::random(60)])->save();
            DB::table('sessions')->where('user_id', $user->id)->delete();
        });

        return $status === Password::PASSWORD_RESET
            ? redirect()->route('login')->with('status', 'Senha redefinida. Entre com a nova senha.')
            : back()->withErrors(['email' => 'O link expirou ou não é válido. Solicite outro.']);
    }

    private function enforceSessionLimit(int $userId, string $currentSessionId): void
    {
        $sessions = DB::table('sessions')->where('user_id', $userId)->where('last_activity', '>=', now()->subHours(24)->timestamp)->orderByDesc('last_activity')->get(['id']);
        foreach ($sessions->skip(1) as $session) {
            DB::table('sessions')->where('id', $session->id)->delete();
        }
    }
}
