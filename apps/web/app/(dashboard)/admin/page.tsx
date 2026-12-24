'use client';

import { useEffect, useState } from 'react';
import { roleLabel } from '@/lib/roles';
import { UsersPanel } from '@/components/admin/UsersPanel';

interface StoredUser {
  id: string;
  email: string;
  displayName: string;
  role: string;
}

const TABS = [
  { key: 'users', label: 'Utilisateurs' },
  { key: 'settings', label: 'Paramètres' },
] as const;

type TabKey = (typeof TABS)[number]['key'];

export default function AdminPage() {
  const [currentUser, setCurrentUser] = useState<StoredUser | null>(null);
  const [resolved, setResolved] = useState(false);
  const [tab, setTab] = useState<TabKey>('users');

  useEffect(() => {
    const userJson = window.localStorage.getItem('user');
    if (userJson) {
      try {
        setCurrentUser(JSON.parse(userJson));
      } catch {
        // Entrée illisible : traitée comme une absence de session.
      }
    }
    setResolved(true);
  }, []);

  // Le rôle n'est lisible qu'après hydratation : `localStorage` n'existe pas
  // au rendu serveur. Sans cet état intermédiaire, la page afficherait un
  // refus d'accès pendant un instant à un administrateur légitime.
  if (!resolved) {
    return <p className="text-sm text-slate-500">Chargement...</p>;
  }

  if (currentUser?.role !== 'ADMIN') {
    return (
      <div>
        <h1 className="mb-2 text-xl font-semibold text-slate-900">Administration</h1>
        <div
          role="alert"
          className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"
        >
          Cette section est réservée aux administrateurs. Votre rôle actuel est{' '}
          <strong>{roleLabel(currentUser?.role)}</strong>.
        </div>
      </div>
    );
  }

  return (
    <div>
      <h1 className="mb-1 text-xl font-semibold text-slate-900">Administration</h1>
      <p className="mb-6 text-sm text-slate-500">
        Comptes utilisateurs et paramètres des documents générés.
      </p>

      <div className="mb-6 border-b border-slate-200">
        <nav className="-mb-px flex gap-6" aria-label="Sections d'administration">
          {TABS.map((item) => {
            const isActive = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                aria-current={isActive ? 'page' : undefined}
                className={`border-b-2 pb-3 text-sm font-medium transition-colors ${
                  isActive
                    ? 'border-brand-500 text-brand-700'
                    : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </div>

      {tab === 'users' && <UsersPanel currentUserId={currentUser.id} />}
      {tab === 'settings' && (
        <p className="text-sm text-slate-500">Paramètres des documents (en cours d&apos;ajout).</p>
      )}
    </div>
  );
}
