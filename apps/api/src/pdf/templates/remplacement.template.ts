import { CompanyIdentity } from './company-identity';
import { escapeHtml, renderDocumentLayout } from './layout';

export interface RemplacementTemplateItem {
  assetType: string;
  previousLabel: string;
  previousAssetTag?: string;
  previousSerialNumber: string;
  newLabel: string;
  newAssetTag?: string;
  newSerialNumber: string;
  comment?: string;
}

export function renderRemplacementHtml(params: {
  reference: string;
  operationDateLabel: string;
  employeeName: string;
  employeeNumber?: string;
  department?: string;
  jobTitle?: string;
  site?: string;
  technicianName: string;
  replacementReason: string;
  comments?: string;
  items: RemplacementTemplateItem[];
  engagementText: string;
  qrCodeDataUrl: string;
  companyIdentity: CompanyIdentity;
  logoDataUrl: string | null;
}): string {
  // Le remplacement compare ancien et nouveau matériel. Pour rester lisible
  // en A4 portrait (le modèle Word n'a que 3 colonnes), chaque équipement
  // occupe deux lignes groupées : « Restitué » puis « Remis ».
  const rows = params.items
    .map(
      (item) => `<tr>
        <td rowspan="2">${escapeHtml(item.assetType)}</td>
        <td class="swap-label">Restitué</td>
        <td>${escapeHtml(item.previousLabel || '-')}</td>
        <td>${escapeHtml(item.previousSerialNumber || '-')}</td>
      </tr>
      <tr>
        <td class="swap-label">Remis</td>
        <td>${escapeHtml(item.newLabel || '-')}</td>
        <td>${escapeHtml(item.newSerialNumber)}</td>
      </tr>`,
    )
    .join('');

  const bodyHtml = `
    <style>
      .swap-label {
        width: 18mm;
        font-size: 8.5pt;
        font-weight: 700;
        color: #0b3f73;
        text-transform: uppercase;
        letter-spacing: 0.3px;
        white-space: nowrap;
      }
    </style>
    <table>
      <thead>
        <tr>
          <th style="width:20%">MAT IT</th>
          <th style="width:18mm">Mouvement</th>
          <th>Modèle</th>
          <th style="width:28%">N° de série</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
    <p class="note-line"><strong>Motif du remplacement :</strong> ${escapeHtml(
      params.replacementReason,
    )}</p>
    ${
      params.comments
        ? `<p class="note-line"><strong>Commentaires :</strong> ${escapeHtml(params.comments)}</p>`
        : ''
    }
  `;

  const attestationHtml =
    `Je soussigné(e) <strong>${escapeHtml(params.employeeName)}</strong>, atteste avoir restitué ` +
    `l'ancien matériel et reçu en remplacement les éléments suivants de la part de ` +
    `<strong>${escapeHtml(params.technicianName)}</strong>, que la société ` +
    `«&nbsp;${escapeHtml(params.companyIdentity.legalName)}&nbsp;» met à ma disposition.`;

  return renderDocumentLayout({
    title: 'Fiche de Remplacement',
    subtitle: 'MAT IT',
    reference: params.reference,
    operationDateLabel: params.operationDateLabel,
    employeeName: params.employeeName,
    employeeNumber: params.employeeNumber,
    department: params.department,
    jobTitle: params.jobTitle,
    site: params.site,
    attestationHtml,
    bodyHtml,
    engagementText: params.engagementText,
    signatureLeftLabel: 'Accord IT',
    signatureRightLabel: 'Accusé de réception utilisateur',
    qrCodeDataUrl: params.qrCodeDataUrl,
    companyIdentity: params.companyIdentity,
    logoDataUrl: params.logoDataUrl,
  });
}
