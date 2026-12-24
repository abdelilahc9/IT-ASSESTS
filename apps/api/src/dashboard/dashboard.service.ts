import { Injectable } from '@nestjs/common';
import { DocumentStatus, DocumentType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export interface DashboardPeriod {
  from?: Date;
  to?: Date;
}

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getStats(period: DashboardPeriod) {
    const dateFilter =
      period.from || period.to
        ? {
            operationDate: {
              ...(period.from ? { gte: period.from } : {}),
              ...(period.to ? { lte: period.to } : {}),
            },
          }
        : {};

    const now = new Date();
    const startOfToday = new Date(now);
    startOfToday.setHours(0, 0, 0, 0);
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const [
      total,
      affectations,
      decharges,
      remplacements,
      waitingSignature,
      signed,
      archived,
      generatedToday,
      affectationsThisMonth,
      dechargesThisMonth,
      recent,
    ] = await Promise.all([
      this.prisma.document.count({ where: dateFilter }),
      this.prisma.document.count({ where: { ...dateFilter, type: DocumentType.AFFECTATION } }),
      this.prisma.document.count({ where: { ...dateFilter, type: DocumentType.DECHARGE } }),
      this.prisma.document.count({ where: { ...dateFilter, type: DocumentType.REMPLACEMENT } }),
      this.prisma.document.count({
        where: { ...dateFilter, status: DocumentStatus.WAITING_SIGNATURE },
      }),
      this.prisma.document.count({ where: { ...dateFilter, status: DocumentStatus.SIGNED } }),
      this.prisma.document.count({ where: { ...dateFilter, status: DocumentStatus.ARCHIVED } }),
      // "Documents générés aujourd'hui" : indépendant du filtre de période
      // sélectionné dans le dashboard, toujours calculé sur la journée en
      // cours (§32 du cahier des charges).
      this.prisma.document.count({ where: { createdAt: { gte: startOfToday } } }),
      this.prisma.document.count({
        where: { type: DocumentType.AFFECTATION, operationDate: { gte: startOfMonth } },
      }),
      this.prisma.document.count({
        where: { type: DocumentType.DECHARGE, operationDate: { gte: startOfMonth } },
      }),
      this.prisma.document.findMany({
        where: dateFilter,
        orderBy: { createdAt: 'desc' },
        take: 10,
        include: { items: true },
      }),
    ]);

    return {
      totalDocuments: total,
      affectations,
      decharges,
      remplacements,
      waitingSignature,
      signed,
      archived,
      generatedToday,
      affectationsThisMonth,
      dechargesThisMonth,
      recentActivity: recent.map((doc) => ({
        id: doc.id,
        reference: doc.reference,
        type: doc.type,
        employeeName: doc.employeeNameSnapshot,
        items: doc.items.map((item) => item.assetTypeSnapshot),
        createdAt: doc.createdAt,
      })),
    };
  }
}
