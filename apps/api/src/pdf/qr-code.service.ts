import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as QRCode from 'qrcode';

/**
 * Génère des QR codes encodant uniquement un token opaque (UUID), jamais
 * d'information personnelle ni la référence humaine du document, afin
 * d'éviter toute énumération de documents par simple lecture visuelle du
 * QR code.
 */
@Injectable()
export class QrCodeService {
  constructor(private readonly configService: ConfigService) {}

  async generateDataUrl(qrToken: string): Promise<string> {
    const baseUrl = this.configService.get<string>('APP_URL', 'http://localhost:3001');
    const targetUrl = `${baseUrl}/documents/verify/${qrToken}`;
    return QRCode.toDataURL(targetUrl, { margin: 1, width: 200 });
  }

  /**
   * Génère un QR code encodant directement l'URL fournie (utilisé pour le
   * lien temporaire de scan smartphone : /mobile-upload/:token). L'appelant
   * est responsable de ne jamais construire cette URL avec des données
   * personnelles ou sensibles au-delà du token opaque lui-même.
   */
  async generateDataUrlForUrl(targetUrl: string): Promise<string> {
    return QRCode.toDataURL(targetUrl, { margin: 1, width: 220 });
  }
}
