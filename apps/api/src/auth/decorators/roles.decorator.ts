import { SetMetadata } from '@nestjs/common';
import { UserRole } from '../roles.enum';

export const ROLES_KEY = 'roles';

/**
 * Décorateur d'endpoint : @Roles(UserRole.ADMIN, UserRole.IT_MANAGER)
 * Utilisé par RolesGuard pour vérifier l'autorisation côté backend.
 * Ne JAMAIS se fier uniquement à un contrôle frontend équivalent.
 */
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);
