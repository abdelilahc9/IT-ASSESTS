import { Injectable, Logger } from '@nestjs/common';
import { IJiraProvider, JiraAsset, JiraEmployee } from '../interfaces/jira-provider.interface';

/**
 * Implémentation Mock de IJiraProvider.
 *
 * Utilisée quand JIRA_MODE=mock (mode par défaut du projet tant que la
 * méthode d'authentification API Jira autorisée par l'organisation n'a
 * pas été confirmée - voir docs/jira-investigation.md).
 *
 * Toutes les données ci-dessous sont fictives et servent uniquement au
 * développement et aux démonstrations.
 */
@Injectable()
export class MockJiraProvider implements IJiraProvider {
  private readonly logger = new Logger(MockJiraProvider.name);

  private readonly employees: JiraEmployee[] = [
    {
      jiraAccountId: 'mock-emp-001',
      fullName: 'Omar Mouad',
      email: 'omar.mouad@example.com',
      employeeNumber: 'EMP-1001',
      department: 'IT Morocco',
      jobTitle: 'Software Engineer',
    },
    {
      jiraAccountId: 'mock-emp-002',
      fullName: 'Sara Bennani',
      email: 'sara.bennani@example.com',
      employeeNumber: 'EMP-1002',
      department: 'Finance',
      jobTitle: 'Comptable',
    },
    {
      jiraAccountId: 'mock-emp-003',
      fullName: 'Yassine El Amrani',
      email: 'yassine.elamrani@example.com',
      employeeNumber: 'EMP-1003',
      department: 'IT Morocco',
      jobTitle: 'IT Support',
    },
  ];

  private readonly assets: JiraAsset[] = [
    {
      jiraAssetId: 'mock-asset-101',
      assetType: 'Laptop',
      assetName: 'Laptop Dell Latitude 5530',
      brand: 'Dell',
      model: 'Latitude 5530',
      assetTag: 'IT-1001',
      serialNumber: 'DP566F4',
      status: 'En service',
      assignedToAccountId: 'mock-emp-001',
    },
    {
      jiraAssetId: 'mock-asset-102',
      assetType: 'Casque',
      assetName: 'Casque Jabra Evolve2 30 SE',
      brand: 'Jabra',
      model: 'Evolve2 30 SE',
      assetTag: 'IT-1002',
      serialNumber: '00082119765',
      status: 'En service',
      assignedToAccountId: 'mock-emp-001',
    },
    {
      jiraAssetId: 'mock-asset-103',
      assetType: 'Souris',
      assetName: 'Souris Dell MS116',
      brand: 'Dell',
      model: 'MS116',
      assetTag: 'IT-1003',
      serialNumber: 'CN-ONMJ83-LO300-584-0DUJ',
      status: 'En service',
      assignedToAccountId: 'mock-emp-001',
    },
    {
      jiraAssetId: 'mock-asset-104',
      assetType: 'Laptop',
      assetName: 'Laptop HP ProBook 450 G9',
      brand: 'HP',
      model: 'ProBook 450 G9',
      assetTag: 'IT-1004',
      serialNumber: '5CD1234ABC',
      status: 'En stock',
    },
    {
      jiraAssetId: 'mock-asset-105',
      assetType: 'Écran',
      assetName: 'Écran Dell P2422H',
      brand: 'Dell',
      model: 'P2422H',
      assetTag: 'IT-1005',
      serialNumber: 'CN-P2422H-0001',
      status: 'En service',
      assignedToAccountId: 'mock-emp-003',
    },
  ];

  async searchEmployees(query: string): Promise<JiraEmployee[]> {
    this.logger.debug(`[MOCK] searchEmployees("${query}")`);
    const normalized = query.trim().toLowerCase();
    if (!normalized) {
      return this.employees;
    }
    return this.employees.filter((employee) =>
      [employee.fullName, employee.email, employee.employeeNumber ?? '']
        .join(' ')
        .toLowerCase()
        .includes(normalized),
    );
  }

  async getEmployee(jiraAccountId: string): Promise<JiraEmployee | null> {
    this.logger.debug(`[MOCK] getEmployee("${jiraAccountId}")`);
    return this.employees.find((e) => e.jiraAccountId === jiraAccountId) ?? null;
  }

  async getAssetsByEmployee(jiraAccountId: string): Promise<JiraAsset[]> {
    this.logger.debug(`[MOCK] getAssetsByEmployee("${jiraAccountId}")`);
    return this.assets.filter((asset) => asset.assignedToAccountId === jiraAccountId);
  }

  async getAsset(jiraAssetId: string): Promise<JiraAsset | null> {
    this.logger.debug(`[MOCK] getAsset("${jiraAssetId}")`);
    return this.assets.find((a) => a.jiraAssetId === jiraAssetId) ?? null;
  }

  async searchAssets(query: string): Promise<JiraAsset[]> {
    this.logger.debug(`[MOCK] searchAssets("${query}")`);
    const normalized = query.trim().toLowerCase();
    if (!normalized) {
      return this.assets;
    }
    return this.assets.filter((asset) =>
      [asset.assetName, asset.model, asset.serialNumber, asset.brand ?? '', asset.assetTag ?? '']
        .join(' ')
        .toLowerCase()
        .includes(normalized),
    );
  }
}
