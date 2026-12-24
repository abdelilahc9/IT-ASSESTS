import { CompanyIdentity } from './company-identity';
import { escapeHtml, renderDocumentLayout } from './layout';

export interface AffectationTemplateItem {
  assetType: string;
  model: string;
  assetTag?: string;
  serialNumber: string;
  comment?: string;
}

export function renderAffectationHtml(params: {
  reference: string;
  operationDateLabel: string;
  employeeName: string;
  employeeNumber?: string;
  department?: string;
  jobTitle?: string;
  site?: string;
  technicianName: string;
  comments?: string;
  items: AffectationTemplateItem[];
  engagementText: string;
  qrCodeDataUrl: string;
  companyIdentity: CompanyIdentity;
  logoDataUrl: string | null;
}): string {
  // Colonnes reprises du modèle Word : MAT IT (type), Modèle, N° de série.
  // L'Asset Tag n'existe pas dans le modèle papier : il est ajouté en
  // dernière colonne uniquement si au moins un équipement en possède un.
  const hasAssetTag = params.items.some((item) => item.assetTag && item.assetTag.trim().length > 0);

  const rows = params.items
    .map(
      (item) => `<tr>
        <td>${escapeHtml(item.assetType)}</td>
        <td>${escapeHtml(item.model || '-')}</td>
        <td>${escapeHtml(item.serialNumber)}</td>
        ${hasAssetTag ? `<td>${escapeHtml(item.assetTag ?? '-')}</td>` : ''}
      </tr>`,
    )
    .join('');

  const bodyHtml = `
    <table>
      <thead>
        <tr>
          <th style="width:22%">MAT IT</th>
          <th>Modèle</th>
          <th style="width:28%">N° de série</th>
          ${hasAssetTag ? '<th style="width:18%">Asset Tag</th>' : ''}
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
    ${
      params.comments
        ? `<p class="note-line"><strong>Commentaires :</strong> ${escapeHtml(params.comments)}</p>`
        : ''
    }
  `;

  const attestationHtml =
    `Je soussigné(e) <strong>${escapeHtml(params.employeeName)}</strong>, atteste avoir reçu les ` +
    `éléments suivants de la part de <strong>${escapeHtml(params.technicianName)}</strong> que la ` +
    `société «&nbsp;${escapeHtml(params.companyIdentity.legalName)}&nbsp;» met à ma disposition.`;

  return renderDocumentLayout({
    title: 'Fiche Affectation',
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
