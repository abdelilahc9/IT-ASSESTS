'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

/**
 * Garde d'accès aux pages authentifiées.
 *
 * Le token JWT vit dans localStorage, donc inaccessible au rendu serveur :
 * la vérification ne peut avoir lieu qu'après hydratation côté client. Sans
 * cette garde, une page du groupe (dashboard) s'affiche même sans session et
 * enchaîne les appels API en 401 sans jamais rediriger l'utilisateur.
 */
export function AuthGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    const token = window.localStorage.getItem('accessToken');
    if (!token) {
      router.replace('/login');
      return;
    }
    setChecked(true);
  }, [router]);

  if (!checked) {
    return (
      <div className="flex min-h-screen flex-1 items-center justify-center" role="status" aria-live="polite">
        <div className="flex flex-col items-center gap-3">
          <div
            className="h-8 w-8 animate-spin rounded-full border-2 border-slate-200 border-t-brand-500"
            aria-hidden="true"
          />
          <p className="text-sm text-slate-500">Vérification de la session…</p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
