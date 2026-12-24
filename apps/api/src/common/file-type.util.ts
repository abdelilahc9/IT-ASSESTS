/**
 * Détection du type réel d'un fichier à partir de son contenu binaire
 * ("magic bytes"), plutôt que de faire confiance à son extension ou à son
 * Content-Type déclaré par le client. Partagé entre l'upload PC
 * (SignedFilesService) et l'upload smartphone (MobileUploadService).
 */

export type DetectableMimeType = 'application/pdf' | 'image/jpeg' | 'image/png';

interface MagicByteRule {
  mime: DetectableMimeType;
  check: (buf: Buffer) => boolean;
}

const MAGIC_BYTE_RULES: MagicByteRule[] = [
  { mime: 'application/pdf', check: (buf) => buf.subarray(0, 4).toString('ascii') === '%PDF' },
  {
    mime: 'image/jpeg',
    check: (buf) => buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff,
  },
  {
    mime: 'image/png',
    check: (buf) =>
      buf.length > 8 &&
      buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  },
];

/**
 * Retourne le type MIME réel détecté à partir du contenu du fichier, ou
 * `null` si le contenu ne correspond à aucun format reconnu.
 */
export function detectMimeTypeFromContent(buffer: Buffer): DetectableMimeType | null {
  const match = MAGIC_BYTE_RULES.find((rule) => rule.check(buffer));
  return match?.mime ?? null;
}

export function fileExtensionForMimeType(mime: DetectableMimeType): string {
  switch (mime) {
    case 'application/pdf':
      return 'pdf';
    case 'image/png':
      return 'png';
    case 'image/jpeg':
      return 'jpg';
  }
}

/**
 * Formats acceptés pour le logo société.
 *
 * Volontairement séparé de `detectMimeTypeFromContent` : ajouter WebP à ce
 * détecteur partagé le ferait accepter aussi pour les scans signés et
 * l'upload smartphone, qui ne le prévoient pas.
 */
export type LogoMimeType = 'image/png' | 'image/jpeg' | 'image/webp';

function isWebp(buf: Buffer): boolean {
  // Conteneur RIFF : « RIFF » + taille sur 4 octets + « WEBP ».
  return (
    buf.length > 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  );
}

export function detectLogoMimeType(buffer: Buffer): LogoMimeType | null {
  if (isWebp(buffer)) return 'image/webp';
  const detected = detectMimeTypeFromContent(buffer);
  if (detected === 'image/png' || detected === 'image/jpeg') return detected;
  return null;
}

/**
 * Repère un contenu SVG/XML, pour opposer un refus explicite plutôt qu'un
 * simple « format non reconnu ». On inspecte le début du fichier sans BOM ni
 * espaces, quel que soit le nom ou le type déclaré par le client.
 */
export function looksLikeSvg(buffer: Buffer): boolean {
  const head = buffer
    .subarray(0, 512)
    .toString('utf8')
    .replace(/^\uFEFF/, '')
    .trimStart()
    .toLowerCase();
  return head.startsWith('<?xml') || head.startsWith('<svg') || head.includes('<svg');
}

export function logoExtensionForMimeType(mime: LogoMimeType): string {
  switch (mime) {
    case 'image/png':
      return 'png';
    case 'image/jpeg':
      return 'jpg';
    case 'image/webp':
      return 'webp';
  }
}
