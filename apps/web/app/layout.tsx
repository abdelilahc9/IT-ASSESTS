import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'IT Asset Document Manager',
  description: 'Gestion documentaire des équipements IT',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      {/*
        Les extensions navigateur (Grammarly, etc.) ajoutent des attributs sur
        <body> avant l'hydratation React, ce qui provoque un avertissement
        « Extra attributes from the server ». Ces attributs sont hors de notre
        contrôle : on neutralise la comparaison sur ce nœud uniquement.
      */}
      <body className="min-h-screen text-slate-900" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
