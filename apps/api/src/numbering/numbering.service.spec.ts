import { NumberingService } from './numbering.service';
import { DocumentType } from '@prisma/client';

/**
 * Ces tests valident le FORMAT et la logique séquentielle du service avec
 * un mock de PrismaService qui simule un état partagé (comme le ferait
 * réellement la table document_sequences). La garantie d'ABSENCE DE
 * COLLISION SOUS CONCURRENCE RÉELLE dépend du verrou SQL "FOR UPDATE" posé
 * en base ; elle doit être revalidée par un test d'intégration contre une
 * vraie instance PostgreSQL (voir test/numbering.integration-spec.ts).
 */
describe('NumberingService', () => {
  function createMockPrisma() {
    let lastValue = 0;
    const prisma = {
      $transaction: jest.fn(async (callback: (tx: unknown) => Promise<number>) => {
        const tx = {
          $executeRaw: jest.fn(),
          $queryRaw: jest.fn().mockImplementation(() => [{ lastValue }]),
        };
        const result = await callback(tx);
        lastValue = result;
        return result;
      }),
    };
    return prisma as any;
  }

  it('génère une référence au format PREFIX-YYYY-XXXXXX', async () => {
    const prisma = createMockPrisma();
    const service = new NumberingService(prisma);
    const reference = await service.generateNextReference(
      DocumentType.AFFECTATION,
      new Date('2026-01-01'),
    );
    expect(reference).toBe('AFF-2026-000001');
  });

  it('incrémente correctement pour des appels séquentiels sur le même type/année', async () => {
    const prisma = createMockPrisma();
    const service = new NumberingService(prisma);
    const date = new Date('2026-01-01');

    const ref1 = await service.generateNextReference(DocumentType.DECHARGE, date);
    const ref2 = await service.generateNextReference(DocumentType.DECHARGE, date);
    const ref3 = await service.generateNextReference(DocumentType.DECHARGE, date);

    expect(ref1).toBe('DECH-2026-000001');
    expect(ref2).toBe('DECH-2026-000002');
    expect(ref3).toBe('DECH-2026-000003');
  });

  it('utilise le préfixe correct par type de document', async () => {
    const prisma = createMockPrisma();
    const service = new NumberingService(prisma);
    const date = new Date('2026-01-01');

    expect(await service.generateNextReference(DocumentType.AFFECTATION, date)).toMatch(/^AFF-/);
  });
});
