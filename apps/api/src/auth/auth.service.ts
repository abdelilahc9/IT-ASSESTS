import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuditAction } from '../audit/audit-action.enum';
import { UserRole } from './roles.enum';

export interface LoginResult {
  accessToken: string;
  user: {
    id: string;
    email: string;
    displayName: string;
    role: UserRole;
  };
}

/**
 * Authentification mode LOCAL (développement).
 * En production, cette logique sera remplacée/complétée par le flux
 * Microsoft Entra ID SSO (non implémenté au MVP).
 */
@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly auditService: AuditService,
  ) {}

  async login(email: string, password: string, ipAddress?: string): Promise<LoginResult> {
    const user = await this.prisma.user.findUnique({ where: { email } });

    const genericError = 'Email ou mot de passe incorrect.';

    if (!user || !user.isActive || !user.passwordHash) {
      await this.auditService.record({
        action: AuditAction.LOGIN_FAILED,
        entityType: 'User',
        ipAddress,
        metadata: { email },
      });
      throw new UnauthorizedException(genericError);
    }

    const passwordValid = await bcrypt.compare(password, user.passwordHash);

    if (!passwordValid) {
      await this.auditService.record({
        userId: user.id,
        action: AuditAction.LOGIN_FAILED,
        entityType: 'User',
        ipAddress,
        metadata: { email },
      });
      throw new UnauthorizedException(genericError);
    }

    const accessToken = await this.jwtService.signAsync({
      sub: user.id,
      email: user.email,
    });

    await this.auditService.record({
      userId: user.id,
      action: AuditAction.LOGIN,
      entityType: 'User',
      entityId: user.id,
      ipAddress,
    });

    return {
      accessToken,
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        role: user.role as UserRole,
      },
    };
  }
}
