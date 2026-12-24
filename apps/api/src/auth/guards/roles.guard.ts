import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { UserRole } from '../roles.enum';
import { AuthenticatedUser } from '../interfaces/authenticated-user.interface';

/**
 * Vérifie que l'utilisateur authentifié possède l'un des rôles requis par
 * @Roles(...). S'applique après JwtAuthGuard (nécessite req.user).
 *
 * Toute vérification de permission côté frontend est purement cosmétique :
 * ce guard est l'autorité réelle sur le contrôle d'accès.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<UserRole[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const user: AuthenticatedUser | undefined = request.user;

    if (!user || !requiredRoles.includes(user.role)) {
      throw new ForbiddenException('Permissions insuffisantes pour cette action.');
    }

    return true;
  }
}
