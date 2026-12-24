import { Controller, Get, NotFoundException, Param, Query, UseGuards } from '@nestjs/common';
import { JiraService } from '../jira/jira.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { UserRole } from '../auth/roles.enum';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Toutes les données employés/équipements exposées ici proviennent de Jira
 * (via JiraService, en lecture seule) ou des documents déjà créés dans
 * l'application. Aucune écriture n'est jamais envoyée vers Jira.
 */
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('employees')
export class EmployeesController {
  constructor(
    private readonly jiraService: JiraService,
    private readonly prisma: PrismaService,
  ) {}

  @Roles(UserRole.ADMIN, UserRole.IT_MANAGER, UserRole.IT_AGENT, UserRole.VIEWER)
  @Get()
  async search(@Query('q') query = '', @CurrentUser() user: AuthenticatedUser) {
    return this.jiraService.searchEmployees(query, user.userId);
  }

  @Roles(UserRole.ADMIN, UserRole.IT_MANAGER, UserRole.IT_AGENT, UserRole.VIEWER)
  @Get(':jiraAccountId')
  async getOne(
    @Param('jiraAccountId') jiraAccountId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const employee = await this.jiraService.getEmployee(jiraAccountId, user.userId);
    if (!employee) {
      throw new NotFoundException('Employé introuvable dans Jira.');
    }
    return employee;
  }

  @Roles(UserRole.ADMIN, UserRole.IT_MANAGER, UserRole.IT_AGENT, UserRole.VIEWER)
  @Get(':jiraAccountId/assets')
  async getAssets(
    @Param('jiraAccountId') jiraAccountId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.jiraService.getAssetsByEmployee(jiraAccountId, user.userId);
  }

  @Roles(UserRole.ADMIN, UserRole.IT_MANAGER, UserRole.IT_AGENT, UserRole.VIEWER)
  @Get(':jiraAccountId/documents')
  async getDocuments(@Param('jiraAccountId') jiraAccountId: string) {
    return this.prisma.document.findMany({
      where: { employeeExternalId: jiraAccountId },
      orderBy: { operationDate: 'desc' },
      include: { items: true },
    });
  }
}
