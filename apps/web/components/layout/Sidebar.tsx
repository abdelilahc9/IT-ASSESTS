'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { clearToken } from '@/lib/api-client';
import { roleLabel as formatRole } from '@/lib/roles';

interface User {
  displayName: string;
  email: string;
  role: string;
}

/**
 * `adminOnly` masque l'entrée aux non-administrateurs. Il s'agit d'un confort
 * d'affichage : l'autorisation réelle est appliquée par `RolesGuard` côté API,
 * seul endroit où elle ne peut pas être contournée.
 */
const NAV_ITEMS = [
  { href: '/dashboard', label: 'Dashboard' },
  { href: '/operations/new', label: 'Nouvelle opération' },
  { href: '/documents', label: 'Documents' },
  { href: '/work-queue', label: 'À traiter' },
  { href: '/employees', label: 'Employés' },
  { href: '/history', label: 'Historique' },
  { href: '/admin', label: 'Administration', adminOnly: true },
];

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [showProfileMenu, setShowProfileMenu] = useState(false);

  useEffect(() => {
    const userJson = window.localStorage.getItem('user');
    if (userJson) {
      try {
        setUser(JSON.parse(userJson));
      } catch {
        // user invalide : ignoré
      }
    }
  }, []);

  function handleLogout() {
    clearToken();
    window.localStorage.removeItem('user');
    router.push('/login');
  }

  const roleLabel = formatRole(user?.role);
  const visibleNavItems = NAV_ITEMS.filter((item) => !item.adminOnly || user?.role === 'ADMIN');

  return (
    <aside className="flex h-screen w-60 flex-col border-r border-slate-200 bg-white">
      <div className="flex h-16 items-center border-b border-slate-200 px-5">
        <span className="text-sm font-semibold text-brand-500">IT Asset Document Manager</span>
      </div>
      <nav className="flex-1 space-y-1 p-3">
        {visibleNavItems.map((item) => {
          const isActive = pathname?.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`block rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-brand-50 text-brand-700'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>

      {user && (
        <div className="relative border-t border-slate-200 p-3">
          <button
            onClick={() => setShowProfileMenu(!showProfileMenu)}
            className="flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left transition-colors hover:bg-slate-50"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-100 text-sm font-semibold text-brand-700">
              {user.displayName.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-slate-900">{user.displayName}</p>
              <p className="truncate text-xs text-slate-500">{roleLabel}</p>
            </div>
            <svg
              className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${showProfileMenu ? 'rotate-180' : ''}`}
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="m19 9-7 7-7-7" />
            </svg>
          </button>

          {showProfileMenu && (
            <>
              <div
                className="fixed inset-0 z-10"
                onClick={() => setShowProfileMenu(false)}
                aria-hidden="true"
              />
              <div className="absolute bottom-full left-3 right-3 z-20 mb-2 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg">
                <div className="border-b border-slate-100 px-4 py-3">
                  <p className="text-sm font-medium text-slate-900">{user.displayName}</p>
                  <p className="mt-0.5 text-xs text-slate-500">{user.email}</p>
                  <p className="mt-1 inline-block rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700">
                    {roleLabel}
                  </p>
                </div>
                <button
                  onClick={handleLogout}
                  className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm text-red-600 transition-colors hover:bg-red-50"
                >
                  <svg
                    className="h-4 w-4"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
                    />
                  </svg>
                  Se déconnecter
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </aside>
  );
}
