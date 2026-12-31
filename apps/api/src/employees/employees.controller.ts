import { Controller, Get, NotFoundException, Param, Query, UseGuards } from '@nestjs/common';
import { JiraService } from '../jira/jira.service';
import { EmployeeDirectoryService } from './employee-directory.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { UserRole } from '../auth/roles.enum';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Les employés viennent du provider d'annuaire (Entra/mock) ; les équipements
 * viennent du provider Jira Assets (lecture seule). Aucun appel d'écriture
 * n'est envoyé vers Jira.
 */
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('employees')
export class EmployeesController {
  constructor(
    private readonly jiraService: JiraService,
    private readonly employeeDirectory: EmployeeDirectoryService,
    private readonly prisma: PrismaService,
  ) {}

  @Roles(UserRole.ADMIN, UserRole.IT_MANAGER, UserRole.IT_AGENT, UserRole.VIEWER)
  @Get()
  async search(@Query('q') query = '', @CurrentUser() user: AuthenticatedUser) {
    return this.employeeDirectory.search(query, user.userId);
  }

  @Roles(UserRole.ADMIN, UserRole.IT_MANAGER, UserRole.IT_AGENT, UserRole.VIEWER)
  @Get('assets/search')
  searchAssets(@Query('q') query = '', @CurrentUser() user: AuthenticatedUser) {
    return this.jiraService.searchAssets(query, user.userId);
  }

  @Roles(UserRole.ADMIN, UserRole.IT_MANAGER, UserRole.IT_AGENT, UserRole.VIEWER)
  @Get(':externalId')
  async getOne(
    @Param('externalId') externalId: string,
  ) {
    const employee = await this.employeeDirectory.getById(externalId);
    if (!employee) {
      throw new NotFoundException('Employé introuvable dans l’annuaire de référence.');
    }
    return employee;
  }

  @Roles(UserRole.ADMIN, UserRole.IT_MANAGER, UserRole.IT_AGENT, UserRole.VIEWER)
  @Get(':externalId/assets')
  async getAssets(
    @Param('externalId') externalId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const employee = await this.employeeDirectory.getById(externalId);
    if (!employee) throw new NotFoundException('Employé introuvable dans l’annuaire de référence.');
    const jiraMatches = await this.jiraService.searchEmployees(employee.email, user.userId);
    const jiraEmployee = jiraMatches.find(
      (match) => match.email.toLocaleLowerCase() === employee.email.toLocaleLowerCase(),
    );
    if (!jiraEmployee) return [];
    return this.jiraService.getAssetsByEmployee(jiraEmployee.jiraAccountId, user.userId);
  }

  @Roles(UserRole.ADMIN, UserRole.IT_MANAGER, UserRole.IT_AGENT, UserRole.VIEWER)
  @Get(':externalId/documents')
  async getDocuments(@Param('externalId') externalId: string) {
    return this.prisma.document.findMany({
      where: { employeeExternalId: externalId },
      orderBy: { operationDate: 'desc' },
      include: { items: true },
    });
  }
}
