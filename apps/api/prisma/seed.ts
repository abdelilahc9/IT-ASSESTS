import { PrismaClient, DocumentStatus, DocumentType } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

const DEV_PASSWORD = 'ChangeMe123!';

async function main() {
  console.log('Seeding DEV : utilisateurs...');

  const passwordHash = await bcrypt.hash(DEV_PASSWORD, 10);

  const admin = await prisma.user.upsert({
    where: { email: 'admin@it-asset.local' },
    update: {},
    create: {
      email: 'admin@it-asset.local',
      displayName: 'Admin IT',
      passwordHash,
      role: 'ADMIN',
    },
  });

  const manager = await prisma.user.upsert({
    where: { email: 'manager@it-asset.local' },
    update: {},
    create: {
      email: 'manager@it-asset.local',
      displayName: 'Manager IT',
      passwordHash,
      role: 'IT_MANAGER',
    },
  });

  const agent = await prisma.user.upsert({
    where: { email: 'agent@it-asset.local' },
    update: {},
    create: {
      email: 'agent@it-asset.local',
      displayName: 'Agent IT',
      passwordHash,
      role: 'IT_AGENT',
    },
  });

  await prisma.user.upsert({
    where: { email: 'viewer@it-asset.local' },
    update: {},
    create: {
      email: 'viewer@it-asset.local',
      displayName: 'Viewer IT',
      passwordHash,
      role: 'VIEWER',
    },
  });

  console.log('Seeding DEV : documents fictifs...');

  // Correspond aux données du MockJiraProvider (Omar Mouad, mock-emp-001).
  const employeeExternalId = 'mock-emp-001';
  const employeeNameSnapshot = 'Omar Mouad';
  const employeeEmailSnapshot = 'omar.mouad@example.com';
  const employeeNumberSnapshot = 'EMP-1001';

  await ensureSequence(DocumentType.AFFECTATION, 2026, 1);

  const existingAff = await prisma.document.findUnique({
    where: { reference: 'AFF-2026-000001' },
  });

  if (!existingAff) {
    await prisma.document.create({
      data: {
        reference: 'AFF-2026-000001',
        type: DocumentType.AFFECTATION,
        status: DocumentStatus.SIGNED,
        employeeExternalId,
        employeeNameSnapshot,
        employeeEmailSnapshot,
        employeeNumberSnapshot,
        createdById: agent.id,
        technicianNameSnapshot: agent.displayName,
        operationDate: new Date('2026-04-14'),
        comments: 'Affectation initiale du poste de travail.',
        signedAt: new Date('2026-04-15'),
        items: {
          create: [
            {
              jiraAssetId: 'mock-asset-101',
              assetTypeSnapshot: 'Laptop',
              assetNameSnapshot: 'Laptop Dell Latitude 5530',
              brandSnapshot: 'Dell',
              modelSnapshot: 'Latitude 5530',
              serialNumberSnapshot: 'DP566F4',
            },
            {
              jiraAssetId: 'mock-asset-102',
              assetTypeSnapshot: 'Casque',
              assetNameSnapshot: 'Casque Jabra Evolve2 30 SE',
              brandSnapshot: 'Jabra',
              modelSnapshot: 'Evolve2 30 SE',
              serialNumberSnapshot: '00082119765',
            },
            {
              jiraAssetId: 'mock-asset-103',
              assetTypeSnapshot: 'Souris',
              assetNameSnapshot: 'Souris Dell MS116',
              brandSnapshot: 'Dell',
              modelSnapshot: 'MS116',
              serialNumberSnapshot: 'CN-ONMJ83-LO300-584-0DUJ',
            },
          ],
        },
        statusHistory: {
          create: [
            { fromStatus: null, toStatus: DocumentStatus.DRAFT, changedById: agent.id },
            {
              fromStatus: DocumentStatus.DRAFT,
              toStatus: DocumentStatus.GENERATED,
              changedById: agent.id,
            },
            {
              fromStatus: DocumentStatus.GENERATED,
              toStatus: DocumentStatus.SIGNED,
              changedById: agent.id,
            },
          ],
        },
      },
    });
  }

  await ensureSequence(DocumentType.DECHARGE, 2026, 1);

  const existingDech = await prisma.document.findUnique({
    where: { reference: 'DECH-2026-000001' },
  });

  if (!existingDech) {
    await prisma.document.create({
      data: {
        reference: 'DECH-2026-000001',
        type: DocumentType.DECHARGE,
        status: DocumentStatus.GENERATED,
        employeeExternalId: 'mock-emp-003',
        employeeNameSnapshot: 'Yassine El Amrani',
        employeeEmailSnapshot: 'yassine.elamrani@example.com',
        employeeNumberSnapshot: 'EMP-1003',
        createdById: manager.id,
        technicianNameSnapshot: manager.displayName,
        operationDate: new Date('2026-08-20'),
        comments: 'Restitution suite à changement de poste.',
        items: {
          create: [
            {
              jiraAssetId: 'mock-asset-105',
              assetTypeSnapshot: 'Écran',
              assetNameSnapshot: 'Écran Dell P2422H',
              brandSnapshot: 'Dell',
              modelSnapshot: 'P2422H',
              serialNumberSnapshot: 'CN-P2422H-0001',
              returnCondition: 'BON_ETAT',
            },
          ],
        },
      },
    });
  }

  console.log('Seed DEV terminé.');
  console.log(`Comptes créés (mot de passe commun : "${DEV_PASSWORD}") :`);
  console.log(` - ${admin.email} (ADMIN)`);
  console.log(` - ${manager.email} (IT_MANAGER)`);
  console.log(` - ${agent.email} (IT_AGENT)`);
  console.log(' - viewer@it-asset.local (VIEWER)');
}

async function ensureSequence(type: DocumentType, year: number, lastValue: number) {
  await prisma.documentSequence.upsert({
    where: { type_year: { type, year } },
    update: { lastValue },
    create: { type, year, lastValue },
  });
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
