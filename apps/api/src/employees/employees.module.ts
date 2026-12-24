import { Module } from '@nestjs/common';
import { JiraModule } from '../jira/jira.module';
import { EmployeesController } from './employees.controller';

@Module({
  imports: [JiraModule],
  controllers: [EmployeesController],
})
export class EmployeesModule {}
