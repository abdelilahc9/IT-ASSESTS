import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JiraModule } from '../jira/jira.module';
import { EmployeesController } from './employees.controller';
import { EMPLOYEE_DIRECTORY_PROVIDER } from './employee-directory.interface';
import { EmployeeDirectoryService } from './employee-directory.service';
import { MockEmployeeDirectoryProvider } from './mock-employee-directory.provider';
import { EntraEmployeeDirectoryProvider } from './entra-employee-directory.provider';

@Module({
  imports: [ConfigModule, JiraModule],
  controllers: [EmployeesController],
  providers: [
    MockEmployeeDirectoryProvider,
    EntraEmployeeDirectoryProvider,
    {
      provide: EMPLOYEE_DIRECTORY_PROVIDER,
      useFactory: (
        config: ConfigService,
        mock: MockEmployeeDirectoryProvider,
        entra: EntraEmployeeDirectoryProvider,
      ) => config.get<string>('EMPLOYEE_DIRECTORY_MODE', 'mock') === 'entra' ? entra : mock,
      inject: [ConfigService, MockEmployeeDirectoryProvider, EntraEmployeeDirectoryProvider],
    },
    EmployeeDirectoryService,
  ],
  exports: [EmployeeDirectoryService],
})
export class EmployeesModule {}
