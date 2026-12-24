import { Inject, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import {
  IJiraProvider,
  JIRA_PROVIDER,
  JiraAsset,
  JiraEmployee,
} from './interfaces/jira-provider.interface';
import { AuditService } from '../audit/audit.service';
import { AuditAction } from '../audit/audit-action.enum';

/**
 * Point d'entrée unique pour toute consultation de données Jira dans
 * l'application. Aucun autre module ne doit importer directement
 * MockJiraProvider / LiveJiraProvider ou un client HTTP Jira.
 *
 * Toutes les erreurs provenant du provider sous-jacent sont interceptées
 * ici pour :
 *  - ne jamais exposer de stack trace / détails techniques à l'appelant ;
 *  - journaliser l'incident (JIRA_SYNC_ERROR) ;
 *  - renvoyer un message générique exploitable par le frontend.
 */
@Injectable()
export class JiraService {
  private readonly logger = new Logger(JiraService.name);

  constructor(
    @Inject(JIRA_PROVIDER) private readonly provider: IJiraProvider,
    private readonly auditService: AuditService,
  ) {}

  async searchEmployees(query: string, userId?: string): Promise<JiraEmployee[]> {
    try {
      const results = await this.provider.searchEmployees(query);
      await this.auditService.record({
        userId,
        action: AuditAction.JIRA_SEARCH,
        entityType: 'Employee',
        metadata: { query, resultCount: results.length },
      });
      return results;
    } catch (error) {
      return this.handleJiraError('searchEmployees', error, userId);
    }
  }

  async getEmployee(jiraAccountId: string, userId?: string): Promise<JiraEmployee | null> {
    try {
      return await this.provider.getEmployee(jiraAccountId);
    } catch (error) {
      return this.handleJiraError('getEmployee', error, userId);
    }
  }

  async getAssetsByEmployee(jiraAccountId: string, userId?: string): Promise<JiraAsset[]> {
    try {
      return await this.provider.getAssetsByEmployee(jiraAccountId);
    } catch (error) {
      return this.handleJiraError('getAssetsByEmployee', error, userId);
    }
  }

  async getAsset(jiraAssetId: string, userId?: string): Promise<JiraAsset | null> {
    try {
      return await this.provider.getAsset(jiraAssetId);
    } catch (error) {
      return this.handleJiraError('getAsset', error, userId);
    }
  }

  async searchAssets(query: string, userId?: string): Promise<JiraAsset[]> {
    try {
      return await this.provider.searchAssets(query);
    } catch (error) {
      return this.handleJiraError('searchAssets', error, userId);
    }
  }

  private async handleJiraError(method: string, error: unknown, userId?: string): Promise<never> {
    const message = error instanceof Error ? error.message : 'Erreur inconnue';
    this.logger.error(`Erreur Jira dans ${method}(): ${message}`);
    await this.auditService.record({
      userId,
      action: AuditAction.JIRA_SYNC_ERROR,
      entityType: 'Jira',
      metadata: { method },
    });
    throw new ServiceUnavailableException('Connexion à Jira temporairement indisponible.');
  }
}
