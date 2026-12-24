import { CompanyIdentity } from './company-identity';

/**
 * Layout HTML commun aux 3 templates de documents.
 *
 * La mise en page reproduit fidèlement le modèle Word officiel
 * « Fiche Affectation » du service IT :
 *
 *   logo société
 *   titre (Fiche Affectation) · libellé MAT IT · date
 *   « Madame, Monsieur, »
 *   phrase d'attestation nominative
 *   tableau du matériel (MAT IT / Modèle / N° de série)
 *   texte d'engagement
 *   « Fait à {ville} en deux exemplaires. »
 *   deux zones de signature (Accord IT / Accusé de réception utilisateur)
 *   mention « Aviser le Service IT »
 *
 * Le pied de page légal (adresse, téléphones, RC/Patente/IF/CNSS) n'est PAS
 * dans ce HTML : il est rendu par Puppeteer via `footerTemplate` afin
 * d'apparaître sur toutes les pages avec la pagination, exactement comme le
 * pied de page Word. Voir `renderLegalFooterTemplate()` ci-dessous.
 */
export function renderDocumentLayout(params: {
  /** Titre principal, ex. « Fiche Affectation ». */
  title: string;
  /** Libellé de la colonne/catégorie, ex. « MAT IT ». */
  subtitle?: string;
  reference: string;
  operationDateLabel: string;
  employeeName: string;
  employeeNumber?: string;
  department?: string;
  jobTitle?: string;
  site?: string;
  /** Phrase d'attestation placée avant le tableau. */
  attestationHtml: string;
  /** Tableau du matériel et compléments éventuels. */
  bodyHtml: string;
  engagementText: string;
  /** Libellé de la zone de signature de gauche. */
  signatureLeftLabel: string;
  /** Libellé de la zone de signature de droite. */
  signatureRightLabel: string;
  qrCodeDataUrl: string;
  /**
   * Identité société, injectée par l'appelant plutôt qu'importée ici : elle
   * est configurable en base et ne peut donc plus être résolue à la
   * compilation.
   */
  companyIdentity: CompanyIdentity;
  /** Logo inliné en data URI, ou `null` pour le repli typographique. */
  logoDataUrl: string | null;
}): string {
  const {
    title,
    subtitle,
    reference,
    operationDateLabel,
    employeeName,
    employeeNumber,
    department,
    jobTitle,
    site,
    attestationHtml,
    bodyHtml,
    engagementText,
    signatureLeftLabel,
    signatureRightLabel,
    qrCodeDataUrl,
    companyIdentity,
    logoDataUrl,
  } = params;

  // Repli typographique si aucun logo n'est configuré ni présent sur disque.
  const brandHtml = logoDataUrl
    ? `<img class="logo" src="${logoDataUrl}" alt="${escapeHtml(companyIdentity.legalName)}" />`
    : `<div class="logo-fallback">
         <span class="logo-fallback-name">${escapeHtml(companyIdentity.legalName)}</span>
         <span class="logo-fallback-service">${escapeHtml(companyIdentity.serviceName)}</span>
       </div>`;

  // Bloc collaborateur : affiché uniquement pour les informations
  // réellement saisies, afin de ne pas alourdir le document avec des « - ».
  const employeeDetails = [
    { label: 'Matricule', value: employeeNumber },
    { label: 'Département', value: department },
    { label: 'Fonction', value: jobTitle },
    { label: 'Site', value: site },
  ].filter((entry) => entry.value && entry.value.trim().length > 0);

  const employeeDetailsHtml =
    employeeDetails.length > 0
      ? `<div class="employee-meta">
           ${employeeDetails
             .map(
               (entry) =>
                 `<span><span class="employee-meta-label">${escapeHtml(entry.label)} :</span> ${escapeHtml(
                   entry.value as string,
                 )}</span>`,
             )
             .join('')}
         </div>`
      : '';

  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8" />
<style>
  @page { size: A4; }

  * { box-sizing: border-box; }

  html, body {
    margin: 0;
    padding: 0;
  }

  body {
    font-family: 'Tahoma', 'Segoe UI', Arial, sans-serif;
    color: #1b1b1b;
    font-size: 10.5pt;
    line-height: 1.55;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }

  /* ---------------------------------------------------------------
     En-tête : logo société + référence du document
     --------------------------------------------------------------- */
  .letterhead {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12mm;
    margin-bottom: 9mm;
  }

  .logo {
    width: 35mm;
    height: auto;
    object-fit: contain;
  }

  .logo-fallback { display: flex; flex-direction: column; }
  .logo-fallback-name {
    font-size: 13pt;
    font-weight: 700;
    color: #0b3f73;
    letter-spacing: 0.2px;
  }
  .logo-fallback-service {
    font-size: 8.5pt;
    color: #6b7280;
    text-transform: uppercase;
    letter-spacing: 1.1px;
  }

  .doc-reference {
    text-align: right;
    font-size: 8.5pt;
    color: #d40e14;
    font-weight: 700;
    line-height: 1.3;
    white-space: nowrap;
  }

  /* ---------------------------------------------------------------
     Titre du document
     --------------------------------------------------------------- */
  .doc-title-block {
    text-align: center;
    margin-bottom: 8mm;
  }

  h1 {
    margin: 0 0 2mm 0;
    font-size: 16pt;
    font-weight: 700;
    color: #000000;
    letter-spacing: 0.3px;
  }

  .doc-category {
    display: block;
    font-size: 13pt;
    font-weight: 700;
    color: #000000;
    letter-spacing: 0.4px;
    margin-bottom: 4mm;
  }

  .doc-date {
    text-align: right;
    font-size: 8.5pt;
    color: #000000;
    margin-bottom: 6mm;
  }

  /* ---------------------------------------------------------------
     Corps
     --------------------------------------------------------------- */
  .salutation { margin: 0 0 4mm 0; }

  .attestation {
    margin: 0 0 6mm 0;
    text-align: justify;
  }
  .attestation strong { font-weight: 700; }

  .employee-meta {
    display: none;
  }

  /* ---------------------------------------------------------------
     Tableau du matériel
     --------------------------------------------------------------- */
  table {
    width: 100%;
    border-collapse: collapse;
    margin: 0 0 6mm 0;
    /* Évite qu'une ligne soit coupée entre deux pages. */
    page-break-inside: auto;
  }

  thead { display: table-header-group; }
  tr { page-break-inside: avoid; }

  th {
    background: #595959;
    color: #ffffff;
    font-size: 9pt;
    font-weight: 700;
    text-align: center;
    padding: 2.4mm 3mm;
    border: 0.8pt solid #000000;
    letter-spacing: 0.2px;
  }

  td {
    border: 0.8pt solid #000000;
    padding: 2.2mm 3mm;
    font-size: 9.5pt;
    vertical-align: middle;
    text-align: center;
  }

  tbody tr:nth-child(even) td { background: #ffffff; }
  tbody tr:nth-child(odd) td { background: #ffffff; }

  .note-line {
    margin: 0 0 3mm 0;
    font-size: 9.5pt;
  }
  .note-line strong { color: #0b3f73; }

  /* ---------------------------------------------------------------
     Engagement et clôture
     --------------------------------------------------------------- */
  .engagement {
    margin: 0 0 6mm 0;
    text-align: justify;
  }

  .closing {
    margin: 0 0 10mm 0;
    font-style: italic;
    color: #374151;
  }

  /* ---------------------------------------------------------------
     Signatures
     --------------------------------------------------------------- */
  .signatures {
    display: flex;
    justify-content: space-between;
    gap: 14mm;
    page-break-inside: avoid;
  }

  .signature-block { width: 47%; }

  .signature-title {
    font-size: 10pt;
    font-weight: 700;
    color: #000000;
    margin-bottom: 1.5mm;
    text-align: center;
  }

  .signature-area {
    height: 28mm;
    border: 1pt solid #000000;
    background: #ffffff;
  }

  .signature-hint {
    font-size: 7.5pt;
    color: #666666;
    margin-top: 1.2mm;
    text-align: center;
  }

  /* ---------------------------------------------------------------
     Bas de contenu : mention IT + QR code de vérification
     --------------------------------------------------------------- */
  .content-bottom {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 10mm;
    margin-top: 9mm;
    page-break-inside: avoid;
  }

  .advise-it {
    font-size: 9pt;
    font-weight: 400;
    color: #000000;
    text-decoration: underline;
  }
  .advise-it span {
    display: block;
    font-weight: 400;
    font-size: 8pt;
    color: #000000;
    text-decoration: none;
    margin-top: 1mm;
  }

  .qr-box { text-align: center; }
  .qr-box img { width: 17mm; height: 17mm; display: block; }
  .qr-box span {
    display: block;
    font-size: 6.5pt;
    color: #9aa8b6;
    margin-top: 0.8mm;
  }
</style>
</head>
<body>
  <div class="letterhead">
    ${brandHtml}
    <div class="doc-reference">${escapeHtml(reference)}</div>
  </div>

  <div class="doc-title-block">
    <h1>${escapeHtml(title)}</h1>
    <span class="doc-category">${escapeHtml(subtitle ?? 'MAT IT')}</span>
  </div>

  <div class="doc-date">${escapeHtml(operationDateLabel)}</div>

  <p class="salutation">Madame, Monsieur,</p>

  <p class="attestation">${attestationHtml}</p>

  ${employeeDetailsHtml}

  ${bodyHtml}

  <p class="engagement">${escapeHtml(engagementText)}</p>

  <p class="closing">Fait à ${escapeHtml(companyIdentity.city)} en deux exemplaires.</p>

  <div class="signatures">
    <div class="signature-block">
      <div class="signature-title">${escapeHtml(signatureLeftLabel)}</div>
      <div class="signature-area"></div>
      <div class="signature-hint">Nom, date et signature</div>
    </div>
    <div class="signature-block">
      <div class="signature-title">${escapeHtml(signatureRightLabel)}</div>
      <div class="signature-area"></div>
      <div class="signature-hint">Nom, date et signature</div>
    </div>
  </div>

  <div class="content-bottom">
    <div class="advise-it">
      Aviser le ${escapeHtml(companyIdentity.serviceName)}
      <span>Tél. ${escapeHtml(companyIdentity.servicePhone)}</span>
    </div>
    <div class="qr-box">
      <img src="${qrCodeDataUrl}" alt="QR code de vérification" />
      <span>Vérification</span>
    </div>
  </div>
</body>
</html>`;
}

/**
 * Pied de page légal rendu par Puppeteer (`footerTemplate`).
 *
 * Contrainte Puppeteer : ce fragment est rendu dans un contexte isolé, sans
 * accès au CSS du document. Tous les styles doivent donc être inline, et
 * seules les classes spéciales `pageNumber` / `totalPages` sont interprétées.
 */
export function renderLegalFooterTemplate(companyIdentity: CompanyIdentity): string {
  const { legalName, addressLine, phoneLine, faxLine, legalMentions } = companyIdentity;

  return `<div style="width:100%; padding:0 14mm; font-family:Tahoma, Arial, sans-serif; font-size:6.5pt; color:#4b5563; line-height:1.45; -webkit-print-color-adjust:exact;">
  <div style="border-top:0.5pt solid #c3ced9; padding-top:2mm; text-align:center;">
    <div style="font-weight:bold; color:#0b3f73;">${escapeHtml(legalName)}</div>
    <div>${escapeHtml(addressLine)}</div>
    <div>Tél : ${escapeHtml(phoneLine)} - Fax : ${escapeHtml(faxLine)}</div>
    <div>${escapeHtml(legalMentions)}</div>
    <div style="margin-top:1mm; color:#9aa8b6;">
      Page <span class="pageNumber"></span> / <span class="totalPages"></span>
    </div>
  </div>
</div>`;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
