/**
 * Client HTTP unique vers le backend NestJS. Le frontend n'appelle JAMAIS
 * Jira directement : toutes les requêtes passent par cette API interne,
 * qui seule détient les credentials Jira côté serveur.
 */
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem('accessToken');
}

export function setToken(token: string): void {
  window.localStorage.setItem('accessToken', token);
}

export function clearToken(): void {
  window.localStorage.removeItem('accessToken');
}

/**
 * Chemins publics ne nécessitant aucune session : une réponse 401 y est
 * fonctionnelle (mauvais identifiants) et ne doit donc pas déclencher de
 * redirection vers la page de connexion.
 */
const PUBLIC_PATHS = ['/auth/login', '/mobile-upload', '/documents/verify'];

function isPublicPath(path: string): boolean {
  return PUBLIC_PATHS.some((publicPath) => path.startsWith(publicPath));
}

/**
 * Session expirée ou absente : le token local est inutilisable. On le purge
 * et on renvoie l'utilisateur vers la page de connexion, sinon l'interface
 * reste affichée en boucle sur des appels 401 sans jamais se rétablir.
 */
function handleUnauthorized(path: string): void {
  if (typeof window === 'undefined' || isPublicPath(path)) return;

  clearToken();
  window.localStorage.removeItem('user');

  if (window.location.pathname !== '/login') {
    window.location.replace('/login?expired=1');
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const token = getToken();

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });

  if (response.status === 401) {
    handleUnauthorized(path);
  }

  if (!response.ok) {
    const body = await response.json().catch(() => ({ message: 'Erreur inconnue' }));
    throw new Error(body.message ?? `Erreur HTTP ${response.status}`);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}

/**
 * Récupère un fichier binaire protégé (PDF généré, scan signé...) en
 * transmettant le JWT via l'en-tête Authorization.
 *
 * Indispensable car un lien direct (`<a href>`) ou `window.open()` vers
 * l'API n'envoie aucun en-tête d'authentification : le backend répondrait
 * alors 401 Unauthorized. Le contenu doit donc être téléchargé par fetch
 * puis exposé au navigateur sous forme d'URL blob locale.
 */
export async function apiFetchBlob(
  path: string,
  options: RequestInit = {},
): Promise<Blob> {
  const token = getToken();

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });

  if (response.status === 401) {
    handleUnauthorized(path);
  }

  if (!response.ok) {
    const body = await response.json().catch(() => ({ message: 'Erreur inconnue' }));
    throw new Error(body.message ?? `Erreur HTTP ${response.status}`);
  }

  return response.blob();
}

/**
 * Envoie un FormData (upload de scan signé...) sur une route protégée.
 *
 * `Content-Type` est délibérément omis : le navigateur doit le générer
 * lui-même pour y inclure la frontière multipart, sinon le backend ne peut
 * pas découper le corps de la requête.
 */
export async function apiFetchFormData<T>(
  path: string,
  formData: FormData,
  options: Omit<RequestInit, 'body'> = {},
): Promise<T> {
  const token = getToken();

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: 'POST',
    ...options,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
    body: formData,
  });

  if (response.status === 401) {
    handleUnauthorized(path);
  }

  if (!response.ok) {
    const body = await response.json().catch(() => ({ message: 'Erreur inconnue' }));
    throw new Error(body.message ?? `Erreur HTTP ${response.status}`);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}
