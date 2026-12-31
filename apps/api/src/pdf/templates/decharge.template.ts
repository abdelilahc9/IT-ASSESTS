import { CompanyIdentity } from './company-identity';
import { escapeHtml, renderDocumentLayout } from './layout';

export interface DechargeTemplateItem {
  assetType: string;
  model: string;
  assetTag?: string;
  serialNumber: string;
  returnCondition: string;
  returnDisposition?: string;
  comment?: string;
}

export function renderDechargeHtml(params: {
  reference: string;
  operationDateLabel: string;
  employeeName: string;
  employeeNumber?: string;
  department?: string;
  jobTitle?: string;
  site?: string;
  technicianName: string;
  comments?: string;
  isOffboarding?: boolean;
  items: DechargeTemplateItem[];
  engagementText: string;
  qrCodeDataUrl: string;
  companyIdentity: CompanyIdentity;
  logoDataUrl: string | null;
}): string {
  const rows = params.items
    .map(
      (item) => `<tr>
        <td>${escapeHtml(item.assetType)}</td>
        <td>${escapeHtml(item.model || '-')}</td>
        <td>${escapeHtml(item.serialNumber)}</td>
        <td>${escapeHtml(item.returnDisposition === 'NOT_RETURNED' ? 'Non restitué' : item.returnCondition)}</td>
        <td>${escapeHtml(item.comment ?? '-')}</td>
      </tr>`,
    )
    .join('');

  const bodyHtml = `
    <table>
      <thead>
        <tr>
          <th style="width:20%">MAT IT</th>
          <th>Modèle</th>
          <th style="width:26%">N° de série</th>
          <th style="width:18%">État</th>
          <th>Observation</th>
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

  // Le texte configurable peut contenir le jeton [NOM UTILISATEUR], remplacé
  // ici par le nom réellement saisi dans le formulaire.
  const engagementText = params.engagementText.replace(
    /\[NOM UTILISATEUR\]/gi,
    params.employeeName,
  );

  const attestationHtml = params.isOffboarding
    ? `Je soussigné(e) <strong>${escapeHtml(params.employeeName)}</strong>, déclare les éléments ` +
      `suivants dans le cadre de mon départ, pour le compte de la société ` +
      `«&nbsp;${escapeHtml(params.companyIdentity.legalName)}&nbsp;».`
    : `Je soussigné(e) <strong>${escapeHtml(params.employeeName)}</strong>, atteste avoir restitué ` +
      `les éléments suivants à <strong>${escapeHtml(params.technicianName)}</strong>, pour le compte ` +
      `de la société «&nbsp;${escapeHtml(params.companyIdentity.legalName)}&nbsp;».`;

  return renderDocumentLayout({
    title: params.isOffboarding ? 'Fiche Décharge — Offboarding' : 'Fiche Décharge',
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
    engagementText,
    signatureLeftLabel: 'Accord IT',
    signatureRightLabel: 'Accusé de restitution utilisateur',
    qrCodeDataUrl: params.qrCodeDataUrl,
    companyIdentity: params.companyIdentity,
    logoDataUrl: params.logoDataUrl,
  });
}
