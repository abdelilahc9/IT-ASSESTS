import * as fs from 'fs';
import * as path from 'path';

/**
 * Chargement du logo société utilisé en en-tête des documents PDF.
 *
 * Puppeteer rend le HTML sans accès au système de fichiers : une balise
 * <img src="file://..."> n'est pas fiable. Le logo est donc lu depuis le
 * disque puis inliné en data URI base64.
 *
 * Le fichier attendu est le premier trouvé parmi les extensions supportées
 * dans `src/pdf/assets/` (copié vers `dist/` au build via nest-cli.json) :
 *   logo.png · logo.svg · logo.jpg · logo.jpeg · logo.webp
 *
 * Si aucun logo n'est présent, la génération ne casse PAS : l'en-tête
 * retombe sur un bloc typographique portant la raison sociale.
 */

const ASSETS_DIR = path.join(__dirname, '..', 'assets');

const LOGO_CANDIDATES = ['logo.png', 'logo.svg', 'logo.jpg', 'logo.jpeg', 'logo.webp'] as const;

const MIME_TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
};

/**
 * Résultat mémoïsé : le logo ne change pas pendant la vie du process, il
 * est inutile de relire le disque à chaque génération de document.
 * `undefined` = pas encore résolu, `null` = résolu et absent.
 */
let cachedLogoDataUrl: string | null | undefined;

export function getCompanyLogoDataUrl(): string | null {
  if (cachedLogoDataUrl !== undefined) {
    return cachedLogoDataUrl;
  }

  for (const fileName of LOGO_CANDIDATES) {
    const filePath = path.join(ASSETS_DIR, fileName);
    try {
      if (!fs.existsSync(filePath)) continue;
      const content = fs.readFileSync(filePath);
      if (content.length === 0) continue;
      const mimeType = MIME_TYPES[path.extname(fileName).toLowerCase()];
      if (!mimeType) continue;
      cachedLogoDataUrl = `data:${mimeType};base64,${content.toString('base64')}`;
      return cachedLogoDataUrl;
    } catch {
      // Logo illisible (droits, fichier corrompu) : on continue, l'en-tête
      // textuel servira de repli. Un document doit toujours pouvoir être
      // généré même sans logo.
      continue;
    }
  }

  cachedLogoDataUrl = null;
  return cachedLogoDataUrl;
}

/** Réinitialise le cache (utile en test). */
export function resetCompanyLogoCache(): void {
  cachedLogoDataUrl = undefined;
}
