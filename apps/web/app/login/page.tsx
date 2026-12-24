'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch, setToken } from '@/lib/api-client';

interface LoginResponse {
  accessToken: string;
  user: { id: string; email: string; displayName: string; role: string };
}

function BrandMark() {
  return (
    <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/20 backdrop-blur-sm">
      <svg
        aria-hidden="true"
        className="h-6 w-6 text-white"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth="1.8"
      >
        <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3.75h7.5l3 3v13.5H6.75V3.75Z" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M14.25 3.75v3h3M9.5 11h5M9.5 14.5h5" />
        <path strokeLinecap="round" strokeLinejoin="round" d="m9.25 18 1.2 1.2 2.3-2.5" />
      </svg>
      <span className="absolute -bottom-1 -right-1 h-3.5 w-3.5 rounded-full border-2 border-[#0b2950] bg-cyan-300" />
    </div>
  );
}

function EyeIcon({ visible }: { visible: boolean }) {
  return visible ? (
    <svg aria-hidden="true" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8">
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 3l18 18M10.6 10.7a2 2 0 0 0 2.7 2.7M9.9 4.3A10.8 10.8 0 0 1 12 4c5.2 0 8.7 5.1 8.7 5.1a10.8 10.8 0 0 1-2.2 2.8M6.5 6.5A15.2 15.2 0 0 0 3.3 9S6.8 14 12 14c.7 0 1.4-.1 2-.3" />
    </svg>
  ) : (
    <svg aria-hidden="true" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8">
      <path strokeLinecap="round" strokeLinejoin="round" d="M2.8 12s3.4-5.2 9.2-5.2S21.2 12 21.2 12s-3.4 5.2-9.2 5.2S2.8 12 2.8 12Z" />
      <circle cx="12" cy="12" r="2.4" />
    </svg>
  );
}

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [supportMessage, setSupportMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [sessionExpired, setSessionExpired] = useState(false);

  useEffect(() => {
    // Redirection posée par api-client lorsqu'une réponse 401 invalide la session.
    setSessionExpired(new URLSearchParams(window.location.search).has('expired'));
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSupportMessage(null);
    setLoading(true);
    try {
      const result = await apiFetch<LoginResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setToken(result.accessToken);
      window.localStorage.setItem('user', JSON.stringify(result.user));
      router.push('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de connexion.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#061a33] text-slate-900">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="login-grid absolute inset-0 opacity-30" />
        <div className="login-orb login-orb-one absolute -left-32 -top-32 h-[28rem] w-[28rem] rounded-full bg-blue-500/25 blur-3xl" />
        <div className="login-orb login-orb-two absolute -bottom-40 right-[10%] h-[30rem] w-[30rem] rounded-full bg-cyan-400/20 blur-3xl" />
        <div className="absolute right-[-8rem] top-[16%] h-80 w-80 rotate-12 rounded-[5rem] border border-white/10 bg-white/[0.025]" />
      </div>

      <div className="relative mx-auto flex min-h-screen w-full max-w-[1600px] items-center justify-center px-4 py-5 sm:px-7 lg:px-10 lg:py-8">
        <section className="grid w-full max-w-6xl overflow-hidden rounded-[2rem] border border-white/15 bg-white/[0.08] shadow-[0_32px_100px_rgba(0,0,0,0.38)] backdrop-blur-2xl lg:min-h-[710px] lg:grid-cols-[1.08fr_0.92fr]">
          <div className="relative hidden overflow-hidden p-12 text-white lg:flex lg:flex-col lg:justify-between xl:p-16">
            <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-br from-[#0b5394]/80 via-[#0b3769]/55 to-transparent" />
            <div aria-hidden="true" className="absolute -right-20 bottom-16 h-80 w-80 rounded-full border border-cyan-200/20" />
            <div aria-hidden="true" className="absolute -right-10 bottom-6 h-56 w-56 rounded-full border border-cyan-200/20" />

            <div className="relative flex items-center gap-3">
              <BrandMark />
              <div>
                <p className="text-sm font-semibold tracking-wide">IT Asset</p>
                <p className="text-xs text-blue-100/70">Document Manager</p>
              </div>
            </div>

            <div className="relative max-w-lg">
              <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-cyan-200/20 bg-cyan-200/10 px-3.5 py-2 text-xs font-medium text-cyan-50 backdrop-blur-sm">
                <span className="h-1.5 w-1.5 rounded-full bg-cyan-300 shadow-[0_0_12px_rgba(103,232,249,0.9)]" />
                Gestion documentaire sécurisée
              </div>
              <h1 className="text-4xl font-semibold leading-[1.15] tracking-[-0.035em] xl:text-5xl">
                Vos actifs IT.
                <span className="mt-2 block bg-gradient-to-r from-white via-blue-100 to-cyan-200 bg-clip-text text-transparent">
                  Une traçabilité maîtrisée.
                </span>
              </h1>
              <p className="mt-6 max-w-md text-base leading-7 text-blue-100/75">
                Centralisez les affectations, décharges et signatures dans un espace fiable, fluide et conçu pour vos opérations IT.
              </p>
            </div>

            <div className="relative grid grid-cols-3 gap-3">
              {[
                ['01', 'Générer'],
                ['02', 'Signer'],
                ['03', 'Archiver'],
              ].map(([number, label]) => (
                <div key={number} className="rounded-2xl border border-white/10 bg-white/[0.06] px-4 py-3.5 backdrop-blur-sm">
                  <p className="text-[10px] font-semibold tracking-[0.18em] text-cyan-200/70">{number}</p>
                  <p className="mt-1 text-sm font-medium text-white/90">{label}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="relative flex items-center bg-white/[0.97] px-5 py-9 sm:px-10 sm:py-12 lg:px-12 xl:px-16">
            <div className="mx-auto w-full max-w-md">
              <div className="mb-9 lg:hidden">
                <div className="inline-flex items-center gap-3 rounded-2xl bg-[#0b3769] px-3.5 py-3 text-white shadow-lg shadow-blue-950/20">
                  <BrandMark />
                  <div className="pr-2">
                    <p className="text-sm font-semibold">IT Asset</p>
                    <p className="text-[11px] text-blue-100/75">Document Manager</p>
                  </div>
                </div>
              </div>

              <div className="mb-8">
                <p className="mb-3 text-xs font-bold uppercase tracking-[0.2em] text-brand-500">Espace sécurisé</p>
                <h2 className="text-3xl font-semibold tracking-[-0.035em] text-slate-950 sm:text-4xl">Bienvenue</h2>
                <p className="mt-3 text-sm leading-6 text-slate-500 sm:text-base">
                  Connectez-vous pour accéder à votre espace de gestion documentaire.
                </p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-5" noValidate>
                <div>
                  <label htmlFor="login-identifier" className="mb-2 block text-sm font-semibold text-slate-700">
                    Email / Identifiant
                  </label>
                  <div className="group relative">
                    <svg aria-hidden="true" className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400 transition-colors group-focus-within:text-brand-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8">
                      <circle cx="12" cy="8" r="3.2" />
                      <path strokeLinecap="round" d="M5.5 19c.7-3.3 3-5 6.5-5s5.8 1.7 6.5 5" />
                    </svg>
                    <input
                      id="login-identifier"
                      type="text"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      autoComplete="username"
                      placeholder="nom@entreprise.com"
                      required
                      aria-describedby={error ? 'login-error' : undefined}
                      className="h-13 w-full rounded-xl border border-slate-200 bg-slate-50/70 py-3.5 pl-12 pr-4 text-sm text-slate-900 outline-none transition-all placeholder:text-slate-400 hover:border-slate-300 focus:border-brand-500 focus:bg-white focus:ring-4 focus:ring-blue-100"
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-2 flex items-center justify-between gap-4">
                    <label htmlFor="login-password" className="text-sm font-semibold text-slate-700">Mot de passe</label>
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setSupportMessage('Pour réinitialiser votre mot de passe, contactez votre administrateur IT.');
                      }}
                      className="text-xs font-semibold text-brand-500 transition-colors hover:text-brand-700 focus-visible:rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 sm:text-sm"
                    >
                      Mot de passe oublié ?
                    </button>
                  </div>
                  <div className="group relative">
                    <svg aria-hidden="true" className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400 transition-colors group-focus-within:text-brand-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8">
                      <rect x="5" y="10" width="14" height="10" rx="2" />
                      <path strokeLinecap="round" d="M8.5 10V7.5a3.5 3.5 0 0 1 7 0V10M12 14v2" />
                    </svg>
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      autoComplete="current-password"
                      placeholder="Saisissez votre mot de passe"
                      required
                      aria-describedby={error ? 'login-error' : undefined}
                      className="h-13 w-full rounded-xl border border-slate-200 bg-slate-50/70 py-3.5 pl-12 pr-12 text-sm text-slate-900 outline-none transition-all placeholder:text-slate-400 hover:border-slate-300 focus:border-brand-500 focus:bg-white focus:ring-4 focus:ring-blue-100"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((current) => !current)}
                      aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                      aria-pressed={showPassword}
                      className="absolute right-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-brand-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                    >
                      <EyeIcon visible={showPassword} />
                    </button>
                  </div>
                </div>

                {sessionExpired && !error && (
                  <div role="status" className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                    <svg aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                      <circle cx="12" cy="12" r="9" /><path strokeLinecap="round" d="M12 7.5v5l3 1.8" />
                    </svg>
                    <span>Votre session a expiré. Merci de vous reconnecter.</span>
                  </div>
                )}

                {error && (
                  <div id="login-error" role="alert" className="flex gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                    <svg aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                      <circle cx="12" cy="12" r="9" /><path strokeLinecap="round" d="M12 8v5M12 16.5h.01" />
                    </svg>
                    <span>{error}</span>
                  </div>
                )}

                {supportMessage && (
                  <div role="status" className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm leading-5 text-brand-700">
                    {supportMessage}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="group relative flex w-full items-center justify-center overflow-hidden rounded-xl bg-gradient-to-r from-brand-700 via-brand-600 to-brand-500 px-5 py-3.5 text-sm font-semibold text-white shadow-[0_12px_28px_rgba(11,83,148,0.28)] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_16px_34px_rgba(11,83,148,0.38)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-200 disabled:cursor-not-allowed disabled:opacity-65 disabled:hover:translate-y-0"
                >
                  <span aria-hidden="true" className="absolute inset-0 translate-x-[-110%] bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-700 group-hover:translate-x-[110%]" />
                  {loading ? (
                    <span className="relative flex items-center gap-2.5">
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                      Connexion en cours...
                    </span>
                  ) : (
                    <span className="relative flex items-center gap-2">
                      Se connecter
                      <svg aria-hidden="true" className="h-4 w-4 transition-transform group-hover:translate-x-1" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                        <path strokeLinecap="round" strokeLinejoin="round" d="m9 18 6-6-6-6" />
                      </svg>
                    </span>
                  )}
                </button>
              </form>

              <div className="mt-8 flex items-center justify-center gap-2 text-xs text-slate-400">
                <svg aria-hidden="true" className="h-4 w-4 text-emerald-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 3 5 6v5c0 4.6 2.9 8.2 7 10 4.1-1.8 7-5.4 7-10V6l-7-3Z" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="m9.5 12 1.7 1.7 3.5-3.7" />
                </svg>
                <span>Connexion chiffrée · Accès réservé au personnel autorisé</span>
              </div>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
