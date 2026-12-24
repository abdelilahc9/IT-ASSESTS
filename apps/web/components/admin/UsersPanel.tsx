'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api-client';
import { ROLE_DESCRIPTIONS, USER_ROLES, roleLabel, type UserRole } from '@/lib/roles';
import {
  CARD_CLASS,
  ERROR_BOX_CLASS,
  INPUT_CLASS,
  LABEL_CLASS,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  SUCCESS_BOX_CLASS,
  passwordIssues,
} from '@/lib/ui';

interface ManagedUser {
  id: string;
  email: string;
  displayName: string;
  role: string;
  isActive: boolean;
  authProvider: string;
  createdAt: string;
}

const EMPTY_CREATE_FORM = {
  displayName: '',
  email: '',
  password: '',
  role: 'IT_AGENT' as UserRole,
};

function RoleBadge({ role }: { role: string }) {
  return (
    <span className="inline-flex items-center rounded-full bg-brand-100 px-2.5 py-0.5 text-xs font-medium text-brand-700">
      {roleLabel(role)}
    </span>
  );
}

function StatusBadge({ isActive }: { isActive: boolean }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
        isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'
      }`}
    >
      {isActive ? 'Actif' : 'Désactivé'}
    </span>
  );
}

export function UsersPanel({ currentUserId }: { currentUserId: string | null }) {
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [createForm, setCreateForm] = useState(EMPTY_CREATE_FORM);
  const [showPassword, setShowPassword] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({ displayName: '', email: '', role: 'IT_AGENT' as UserRole });
  const [savingEdit, setSavingEdit] = useState(false);

  const [resettingId, setResettingId] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  const [busyId, setBusyId] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setListError(null);
    try {
      setUsers(await apiFetch<ManagedUser[]>('/users'));
    } catch (err) {
      setListError(err instanceof Error ? err.message : 'Impossible de charger les utilisateurs.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  /**
   * Un administrateur ne peut pas se retirer ses propres droits, et le dernier
   * administrateur actif doit rester en place. Les mêmes règles sont appliquées
   * côté API : ce calcul ne sert qu'à griser les boutons plutôt qu'à laisser
   * l'utilisateur découvrir le refus après coup.
   */
  const activeAdminCount = users.filter((u) => u.role === 'ADMIN' && u.isActive).length;

  function lockReason(user: ManagedUser): string | null {
    if (user.id === currentUserId) return 'Vous ne pouvez pas modifier votre propre compte ici.';
    if (user.role === 'ADMIN' && user.isActive && activeAdminCount <= 1) {
      return 'Dernier administrateur actif : nommez un autre administrateur avant de le modifier.';
    }
    return null;
  }

  function resetFeedback() {
    setNotice(null);
    setActionError(null);
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setCreateError(null);
    resetFeedback();

    const issues = passwordIssues(createForm.password);
    if (issues.length > 0) {
      setCreateError(`Le mot de passe doit contenir ${issues.join(', ')}.`);
      return;
    }

    setCreating(true);
    try {
      const created = await apiFetch<ManagedUser>('/users', {
        method: 'POST',
        body: JSON.stringify(createForm),
      });
      setNotice(
        `Compte créé pour ${created.displayName} (${created.email}). Communiquez-lui son mot de passe par un canal sécurisé.`,
      );
      setCreateForm(EMPTY_CREATE_FORM);
      setShowPassword(false);
      await loadUsers();
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Erreur lors de la création du compte.');
    } finally {
      setCreating(false);
    }
  }

  function startEdit(user: ManagedUser) {
    resetFeedback();
    setResettingId(null);
    setEditingId(user.id);
    setEditForm({
      displayName: user.displayName,
      email: user.email,
      role: user.role as UserRole,
    });
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingId) return;
    resetFeedback();
    setSavingEdit(true);
    try {
      await apiFetch(`/users/${editingId}`, {
        method: 'PATCH',
        body: JSON.stringify(editForm),
      });
      setNotice('Compte mis à jour.');
      setEditingId(null);
      await loadUsers();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Erreur lors de la mise à jour.');
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleToggleActive(user: ManagedUser) {
    resetFeedback();
    setBusyId(user.id);
    try {
      await apiFetch(`/users/${user.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !user.isActive }),
      });
      setNotice(
        user.isActive
          ? `${user.displayName} est désactivé et ne peut plus se connecter.`
          : `${user.displayName} est réactivé.`,
      );
      await loadUsers();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Erreur lors du changement de statut.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!resettingId) return;
    resetFeedback();

    const issues = passwordIssues(newPassword);
    if (issues.length > 0) {
      setActionError(`Le mot de passe doit contenir ${issues.join(', ')}.`);
      return;
    }

    setSavingPassword(true);
    try {
      await apiFetch(`/users/${resettingId}/password`, {
        method: 'PATCH',
        body: JSON.stringify({ password: newPassword }),
      });
      setNotice('Mot de passe réinitialisé. Transmettez-le par un canal sécurisé.');
      setResettingId(null);
      setNewPassword('');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Erreur lors de la réinitialisation.');
    } finally {
      setSavingPassword(false);
    }
  }

  async function handleDelete(user: ManagedUser) {
    resetFeedback();
    const confirmed = window.confirm(
      `Supprimer définitivement le compte de ${user.displayName} (${user.email}) ?\n\n` +
        "Cette action est irréversible. Si le compte a créé des documents, la suppression sera refusée : désactivez-le à la place.",
    );
    if (!confirmed) return;

    setBusyId(user.id);
    try {
      await apiFetch(`/users/${user.id}`, { method: 'DELETE' });
      setNotice(`Compte de ${user.displayName} supprimé.`);
      await loadUsers();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Erreur lors de la suppression.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      <section className={`mb-8 ${CARD_CLASS}`}>
        <h2 className="mb-4 text-sm font-semibold text-slate-700">Créer un utilisateur</h2>

        <form onSubmit={handleCreate} noValidate>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className={LABEL_CLASS} htmlFor="displayName">
                Nom affiché
              </label>
              <input
                id="displayName"
                value={createForm.displayName}
                onChange={(e) => setCreateForm({ ...createForm, displayName: e.target.value })}
                required
                minLength={2}
                maxLength={120}
                autoComplete="off"
                placeholder="Prénom Nom"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className={LABEL_CLASS} htmlFor="email">
                Adresse email
              </label>
              <input
                id="email"
                type="email"
                value={createForm.email}
                onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                required
                autoComplete="off"
                placeholder="prenom.nom@entreprise.com"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className={LABEL_CLASS} htmlFor="password">
                Mot de passe initial
              </label>
              <div className="flex gap-2">
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  value={createForm.password}
                  onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
                  required
                  autoComplete="new-password"
                  aria-describedby="password-hint"
                  className={INPUT_CLASS}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="shrink-0 rounded-md border border-slate-300 px-3 text-sm text-slate-600 hover:bg-slate-50"
                  aria-pressed={showPassword}
                >
                  {showPassword ? 'Masquer' : 'Afficher'}
                </button>
              </div>
              <p id="password-hint" className="mt-1 text-xs text-slate-500">
                12 caractères minimum, avec majuscule, minuscule, chiffre et caractère spécial.
              </p>
            </div>

            <div>
              <label className={LABEL_CLASS} htmlFor="role">
                Rôle
              </label>
              <select
                id="role"
                value={createForm.role}
                onChange={(e) => setCreateForm({ ...createForm, role: e.target.value as UserRole })}
                className={INPUT_CLASS}
              >
                {USER_ROLES.map((role) => (
                  <option key={role} value={role}>
                    {roleLabel(role)}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-xs text-slate-500">{ROLE_DESCRIPTIONS[createForm.role]}</p>
            </div>
          </div>

          {createError && (
            <p role="alert" className={`mt-4 ${ERROR_BOX_CLASS}`}>
              {createError}
            </p>
          )}

          <div className="mt-5">
            <button type="submit" disabled={creating} className={PRIMARY_BUTTON_CLASS}>
              {creating ? 'Création...' : 'Créer le compte'}
            </button>
          </div>
        </form>
      </section>

      <section>
        <h2 className="mb-3 text-sm font-semibold text-slate-700">
          Utilisateurs{' '}
          {users.length > 0 && <span className="font-normal text-slate-400">({users.length})</span>}
        </h2>

        {notice && (
          <p role="status" className={`mb-3 ${SUCCESS_BOX_CLASS}`}>
            {notice}
          </p>
        )}
        {actionError && (
          <p role="alert" className={`mb-3 ${ERROR_BOX_CLASS}`}>
            {actionError}
          </p>
        )}
        {listError && <p className="mb-3 text-sm text-red-600">{listError}</p>}
        {loading && <p className="mb-3 text-sm text-slate-500">Chargement des utilisateurs...</p>}

        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2">Nom</th>
                <th className="px-4 py-2">Email</th>
                <th className="px-4 py-2">Rôle</th>
                <th className="px-4 py-2">Statut</th>
                <th className="px-4 py-2">Créé le</th>
                <th className="px-4 py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((user) => {
                const locked = lockReason(user);
                const isBusy = busyId === user.id;
                return (
                  <tr key={user.id} className={user.isActive ? undefined : 'bg-slate-50/60'}>
                    <td className="px-4 py-2 font-medium text-slate-800">
                      {user.displayName}
                      {user.id === currentUserId && (
                        <span className="ml-2 text-xs font-normal text-slate-400">(vous)</span>
                      )}
                    </td>
                    <td className="px-4 py-2 text-slate-600">{user.email}</td>
                    <td className="px-4 py-2">
                      <RoleBadge role={user.role} />
                    </td>
                    <td className="px-4 py-2">
                      <StatusBadge isActive={user.isActive} />
                    </td>
                    <td className="px-4 py-2 text-slate-500">
                      {new Date(user.createdAt).toLocaleDateString('fr-FR')}
                    </td>
                    <td className="px-4 py-2">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => startEdit(user)}
                          disabled={Boolean(locked) || isBusy}
                          title={locked ?? 'Modifier le compte'}
                          className="text-brand-600 hover:underline disabled:cursor-not-allowed disabled:text-slate-300 disabled:no-underline"
                        >
                          Modifier
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            resetFeedback();
                            setEditingId(null);
                            setResettingId(user.id);
                            setNewPassword('');
                          }}
                          disabled={isBusy}
                          className="text-slate-600 hover:underline disabled:cursor-not-allowed disabled:text-slate-300"
                        >
                          Mot de passe
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleActive(user)}
                          disabled={Boolean(locked) || isBusy}
                          title={locked ?? (user.isActive ? 'Désactiver' : 'Réactiver')}
                          className="text-slate-600 hover:underline disabled:cursor-not-allowed disabled:text-slate-300"
                        >
                          {user.isActive ? 'Désactiver' : 'Réactiver'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(user)}
                          disabled={Boolean(locked) || isBusy}
                          title={locked ?? 'Supprimer définitivement'}
                          className="text-red-600 hover:underline disabled:cursor-not-allowed disabled:text-slate-300"
                        >
                          Supprimer
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {!loading && users.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-sm text-slate-500">
                    Aucun utilisateur.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {editingId && (
        <section className={`mt-6 ${CARD_CLASS}`}>
          <h3 className="mb-4 text-sm font-semibold text-slate-700">Modifier le compte</h3>
          <form onSubmit={handleSaveEdit} noValidate>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div>
                <label className={LABEL_CLASS} htmlFor="edit-displayName">
                  Nom affiché
                </label>
                <input
                  id="edit-displayName"
                  value={editForm.displayName}
                  onChange={(e) => setEditForm({ ...editForm, displayName: e.target.value })}
                  required
                  minLength={2}
                  maxLength={120}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className={LABEL_CLASS} htmlFor="edit-email">
                  Adresse email
                </label>
                <input
                  id="edit-email"
                  type="email"
                  value={editForm.email}
                  onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                  required
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className={LABEL_CLASS} htmlFor="edit-role">
                  Rôle
                </label>
                <select
                  id="edit-role"
                  value={editForm.role}
                  onChange={(e) => setEditForm({ ...editForm, role: e.target.value as UserRole })}
                  className={INPUT_CLASS}
                >
                  {USER_ROLES.map((role) => (
                    <option key={role} value={role}>
                      {roleLabel(role)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="mt-5 flex gap-2">
              <button type="submit" disabled={savingEdit} className={PRIMARY_BUTTON_CLASS}>
                {savingEdit ? 'Enregistrement...' : 'Enregistrer'}
              </button>
              <button
                type="button"
                onClick={() => setEditingId(null)}
                className={SECONDARY_BUTTON_CLASS}
              >
                Annuler
              </button>
            </div>
          </form>
        </section>
      )}

      {resettingId && (
        <section className={`mt-6 ${CARD_CLASS}`}>
          <h3 className="mb-4 text-sm font-semibold text-slate-700">Réinitialiser le mot de passe</h3>
          <form onSubmit={handleResetPassword} noValidate>
            <div className="max-w-md">
              <label className={LABEL_CLASS} htmlFor="reset-password">
                Nouveau mot de passe
              </label>
              <input
                id="reset-password"
                type="text"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                autoComplete="new-password"
                aria-describedby="reset-hint"
                className={INPUT_CLASS}
              />
              <p id="reset-hint" className="mt-1 text-xs text-slate-500">
                12 caractères minimum, avec majuscule, minuscule, chiffre et caractère spécial. Le
                mot de passe est affiché en clair pour que vous puissiez le transmettre, puis il
                n&apos;est plus jamais consultable.
              </p>
            </div>
            <div className="mt-5 flex gap-2">
              <button type="submit" disabled={savingPassword} className={PRIMARY_BUTTON_CLASS}>
                {savingPassword ? 'Réinitialisation...' : 'Réinitialiser'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setResettingId(null);
                  setNewPassword('');
                }}
                className={SECONDARY_BUTTON_CLASS}
              >
                Annuler
              </button>
            </div>
          </form>
        </section>
      )}

      <p className="mt-6 text-xs text-slate-400">
        La suppression est refusée pour un compte lié à des documents déjà émis : son nom figure sur
        des pièces ayant valeur de preuve. Utilisez la désactivation, qui bloque la connexion tout en
        conservant cette trace.
      </p>
    </div>
  );
}
