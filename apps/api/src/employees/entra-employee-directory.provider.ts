import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  EmployeeDirectoryEmployee,
  IEmployeeDirectoryProvider,
} from './employee-directory.interface';

interface GraphUser {
  id: string;
  displayName?: string;
  givenName?: string;
  surname?: string;
  mail?: string;
  userPrincipalName?: string;
  employeeId?: string;
  department?: string;
  jobTitle?: string;
  officeLocation?: string;
  accountEnabled?: boolean;
}

interface GraphUsersResponse {
  value: GraphUser[];
}

interface GraphTokenResponse {
  access_token: string;
  expires_in: number;
}

@Injectable()
export class EntraEmployeeDirectoryProvider implements IEmployeeDirectoryProvider {
  private readonly logger = new Logger(EntraEmployeeDirectoryProvider.name);
  private accessToken: string | null = null;
  private tokenExpiresAt = 0;

  constructor(private readonly config: ConfigService) {}

  async search(query: string): Promise<EmployeeDirectoryEmployee[]> {
    const normalized = query.trim();
    if (normalized.length < 2) return [];
    const escaped = normalized.replace(/'/g, "''");
    const filter =
      `accountEnabled eq true and (` +
      `startswith(displayName,'${escaped}') or ` +
      `startswith(mail,'${escaped}') or ` +
      `startswith(userPrincipalName,'${escaped}'))`;
    const employees = await this.fetchUsers(this.usersUrl(filter));
    if (!/\d/.test(normalized)) return employees;

    const exactEmployeeIdFilter =
      `accountEnabled eq true and employeeId eq '${escaped}'`;
    const byEmployeeId = await this.fetchUsers(this.usersUrl(exactEmployeeIdFilter));
    return [...new Map([...employees, ...byEmployeeId].map((employee) => [employee.externalId, employee])).values()].slice(0, 25);
  }

  async getById(externalId: string): Promise<EmployeeDirectoryEmployee | null> {
    const response = await this.graphFetch(
      `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(externalId)}?` +
        '$select=id,displayName,givenName,surname,mail,userPrincipalName,employeeId,department,jobTitle,officeLocation,accountEnabled',
    );
    if (response.status === 404) return null;
    if (!response.ok) return this.fail('lookup');
    const user = (await response.json()) as GraphUser;
    return user.accountEnabled === false ? null : this.mapUser(user);
  }

  private async fetchUsers(url: string): Promise<EmployeeDirectoryEmployee[]> {
    const response = await this.graphFetch(url);
    if (!response.ok) return this.fail('search');
    const result = (await response.json()) as GraphUsersResponse;
    return result.value
      .filter((user) => user.accountEnabled !== false)
      .map((user) => this.mapUser(user));
  }

  private usersUrl(filter: string): string {
    const url = new URL('https://graph.microsoft.com/v1.0/users');
    url.searchParams.set(
      '$select',
      'id,displayName,givenName,surname,mail,userPrincipalName,employeeId,department,jobTitle,officeLocation,accountEnabled',
    );
    url.searchParams.set('$filter', filter);
    url.searchParams.set('$top', '25');
    return url.toString();
  }

  private mapUser(user: GraphUser): EmployeeDirectoryEmployee {
    const email = user.mail ?? user.userPrincipalName;
    if (!user.id || !user.displayName || !email) {
      throw new ServiceUnavailableException(
        'La fiche employé Entra ne contient pas les champs requis.',
      );
    }
    return {
      externalId: user.id,
      fullName: user.displayName,
      firstName: user.givenName,
      lastName: user.surname,
      email,
      employeeNumber: user.employeeId,
      department: user.department,
      jobTitle: user.jobTitle,
      site: user.officeLocation,
    };
  }

  private async graphFetch(url: string): Promise<Response> {
    const token = await this.getAccessToken();
    try {
      return await fetch(url, {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
          ConsistencyLevel: 'eventual',
        },
      });
    } catch (error) {
      this.logger.error('Microsoft Graph request failed', error instanceof Error ? error.stack : undefined);
      throw new ServiceUnavailableException('Annuaire Entra temporairement indisponible.');
    }
  }

  private async getAccessToken(): Promise<string> {
    if (this.accessToken && Date.now() < this.tokenExpiresAt - 60_000) return this.accessToken;
    const tenantId = this.config.get<string>('ENTRA_TENANT_ID');
    const clientId = this.config.get<string>('ENTRA_CLIENT_ID');
    const clientSecret = this.config.get<string>('ENTRA_CLIENT_SECRET');
    if (!tenantId || !clientId || !clientSecret) {
      throw new ServiceUnavailableException(
        'L’accès à l’annuaire Entra n’est pas configuré (identifiants applicatifs manquants).',
      );
    }

    const body = new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      scope: 'https://graph.microsoft.com/.default',
      grant_type: 'client_credentials',
    });
    let response: Response;
    try {
      response = await fetch(
        `https://login.microsoftonline.com/${encodeURIComponent(tenantId)}/oauth2/v2.0/token`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body,
        },
      );
    } catch (error) {
      this.logger.error('Microsoft identity token request failed', error instanceof Error ? error.stack : undefined);
      throw new ServiceUnavailableException('Authentification Entra temporairement indisponible.');
    }
    if (!response.ok) {
      this.logger.error(`Microsoft identity token request returned HTTP ${response.status}`);
      throw new ServiceUnavailableException('Authentification Entra temporairement indisponible.');
    }
    const result = (await response.json()) as GraphTokenResponse;
    this.accessToken = result.access_token;
    this.tokenExpiresAt = Date.now() + result.expires_in * 1000;
    return this.accessToken;
  }

  private fail(operation: string): never {
    this.logger.error(`Microsoft Graph employee ${operation} returned an unsuccessful response.`);
    throw new ServiceUnavailableException('Annuaire Entra temporairement indisponible.');
  }
}
