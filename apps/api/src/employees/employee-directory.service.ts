import { Inject, Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { AuditAction } from '../audit/audit-action.enum';
import {
  EMPLOYEE_DIRECTORY_PROVIDER,
  EmployeeDirectoryEmployee,
  IEmployeeDirectoryProvider,
} from './employee-directory.interface';

@Injectable()
export class EmployeeDirectoryService {
  constructor(
    @Inject(EMPLOYEE_DIRECTORY_PROVIDER)
    private readonly provider: IEmployeeDirectoryProvider,
    private readonly audit: AuditService,
  ) {}

  async search(query: string, userId?: string): Promise<EmployeeDirectoryEmployee[]> {
    const employees = await this.provider.search(query);
    await this.audit.record({
      userId,
      action: AuditAction.EMPLOYEE_DIRECTORY_SEARCH,
      entityType: 'Employee',
      metadata: { resultCount: employees.length },
    });
    return employees;
  }

  getById(externalId: string): Promise<EmployeeDirectoryEmployee | null> {
    return this.provider.getById(externalId);
  }
}
