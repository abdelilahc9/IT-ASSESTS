import { ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from './roles.guard';
import { UserRole } from '../roles.enum';

function makeContext(user: unknown, handlerRoles: UserRole[] | undefined) {
  const reflector = {
    getAllAndOverride: jest.fn().mockReturnValue(handlerRoles),
  } as unknown as Reflector;
  const context = {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as any;
  return { reflector, context };
}

describe('RolesGuard', () => {
  it("autorise l'accès si aucun rôle n'est requis sur la route", () => {
    const { reflector, context } = makeContext({ role: UserRole.VIEWER }, undefined);
    const guard = new RolesGuard(reflector);
    expect(guard.canActivate(context)).toBe(true);
  });

  it("autorise l'accès si le rôle de l'utilisateur est dans la liste requise", () => {
    const { reflector, context } = makeContext({ role: UserRole.IT_AGENT }, [
      UserRole.IT_AGENT,
      UserRole.ADMIN,
    ]);
    const guard = new RolesGuard(reflector);
    expect(guard.canActivate(context)).toBe(true);
  });

  it("refuse l'accès (403) si le rôle de l'utilisateur n'est pas autorisé", () => {
    const { reflector, context } = makeContext({ role: UserRole.VIEWER }, [UserRole.ADMIN]);
    const guard = new RolesGuard(reflector);
    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });

  it("refuse l'accès si aucun utilisateur n'est présent sur la requête", () => {
    const { reflector, context } = makeContext(undefined, [UserRole.ADMIN]);
    const guard = new RolesGuard(reflector);
    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });
});
