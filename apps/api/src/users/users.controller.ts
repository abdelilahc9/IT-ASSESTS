import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Ip,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { UsersService } from './users.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { UserRole } from '../auth/roles.enum';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';

/**
 * Administration des comptes applicatifs, réservée au rôle ADMIN.
 *
 * `RolesGuard` autorise l'accès en l'absence de `@Roles()` : chaque route
 * doit donc porter l'annotation explicitement, sinon elle deviendrait
 * ouverte à tout utilisateur authentifié.
 */
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Roles(UserRole.ADMIN)
  @Get()
  listUsers() {
    return this.usersService.listUsers();
  }

  @Roles(UserRole.ADMIN)
  @Post()
  createUser(
    @Body() dto: CreateUserDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ipAddress: string,
  ) {
    return this.usersService.createUser(dto, actor.userId, ipAddress);
  }

  @Roles(UserRole.ADMIN)
  @Patch(':id')
  updateUser(
    @Param('id') id: string,
    @Body() dto: UpdateUserDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ipAddress: string,
  ) {
    return this.usersService.updateUser(id, dto, actor.userId, ipAddress);
  }

  @Roles(UserRole.ADMIN)
  @Patch(':id/password')
  @HttpCode(HttpStatus.NO_CONTENT)
  async resetPassword(
    @Param('id') id: string,
    @Body() dto: ResetPasswordDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ipAddress: string,
  ) {
    await this.usersService.resetPassword(id, dto.password, actor.userId, ipAddress);
  }

  @Roles(UserRole.ADMIN)
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteUser(
    @Param('id') id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ipAddress: string,
  ) {
    await this.usersService.deleteUser(id, actor.userId, ipAddress);
  }
}
