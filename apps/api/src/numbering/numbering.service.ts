import { Injectable } from '@nestjs/common';
import { DocumentType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

const PREFIXES: Record<DocumentType, string> = {
  AFFECTATION: 'AFF',
  DECHARGE: 'DECH',
  REMPLACEMENT: 'REM',
};

const SEQUENCE_PADDING = 6;

/**
 * Génère des références documentaires uniques et transactionnelles au
 * format PREFIX-YYYY-XXXXXX (ex: AFF-2026-000001).
 *
 * La génération repose sur une transaction SQL avec verrouillage de ligne
 * (SELECT ... FOR UPDATE via $queryRaw, upsert atomique) afin de garantir
 * l'absence de doublon même si deux techniciens créent un document au même
 * instant.
 */
@Injectable()
export class NumberingService {
  constructor(private readonly prisma: PrismaService) {}

  async generateNextReference(type: DocumentType, date: Date = new Date()): Promise<string> {
    const year = date.getFullYear();

    const nextValue = await this.prisma.$transaction(async (tx) => {
      // Verrouille (ou crée) la ligne de séquence correspondant à ce
      // (type, année) pour la durée de la transaction, empêchant toute
      // lecture concurrente de la même ligne jusqu'au commit.
      await tx.$executeRaw`
        INSERT INTO document_sequences (type, year, "lastValue")
        VALUES (${type}::"DocumentType", ${year}, 0)
        ON CONFLICT (type, year) DO NOTHING
      `;

      const rows = await tx.$queryRaw<{ lastValue: number }[]>`
        SELECT "lastValue" FROM document_sequences
        WHERE type = ${type}::"DocumentType" AND year = ${year}
        FOR UPDATE
      `;

      const current = rows[0]?.lastValue ?? 0;
      const next = current + 1;

      await tx.$executeRaw`
        UPDATE document_sequences
        SET "lastValue" = ${next}
        WHERE type = ${type}::"DocumentType" AND year = ${year}
      `;

      return next;
    });

    const paddedValue = String(nextValue).padStart(SEQUENCE_PADDING, '0');
    return `${PREFIXES[type]}-${year}-${paddedValue}`;
  }
}
