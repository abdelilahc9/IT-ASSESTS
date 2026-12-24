import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuditAction } from '../audit/audit-action.enum';
import { UserRole } from '../auth/roles.enum';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { BCRYPT_COST } from './dto/password-policy';

/**
 * Projection publique d'un utilisateur.
 *
 * `passwordHash` est exclu explicitement plutôt que supprimé après lecture :
 * un `select` garantit que le hash ne quitte jamais la couche base de
 * données, même si la réponse est un jour sérialisée ailleurs.
 */
const PUBLIC_USER_SELECT = {
  id: true,
  email: true,
  displayName: true,
  role: true,
  isActive: true,
  authProvider: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

export type PublicUser = Prisma.UserGetPayload<{ select: typeof PUBLIC_USER_SELECT }>;

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  listUsers(): Promise<PublicUser[]> {
    return this.prisma.user.findMany({
      select: PUBLIC_USER_SELECT,
      orderBy: [{ isActive: 'desc' }, { createdAt: 'desc' }],
    });
  }

  async createUser(dto: CreateUserDto, actorId: string, ipAddress?: string): Promise<PublicUser> {
    const existing = await this.prisma.user.findUnique({
      where: { email: dto.email },
      select: { id: true },
    });

    if (existing) {
      throw new ConflictException('Un compte existe déjà avec cette adresse email.');
    }

    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_COST);

    let user: PublicUser;
    try {
      user = await this.prisma.user.create({
        data: {
          email: dto.email,
          displayName: dto.displayName,
          passwordHash,
          role: dto.role,
          // Compte à identifiants locaux : `entraObjectId` reste nul, sinon
          // la contrainte unique sur ce champ ferait échouer la création du
          // deuxième compte local.
          authProvider: 'LOCAL',
        },
        select: PUBLIC_USER_SELECT,
      });
    } catch (error) {
      // Deux créations simultanées passent toutes deux la vérification
      // ci-dessus : seule la contrainte unique de Postgres tranche.
      if (this.isUniqueEmailViolation(error)) {
        throw new ConflictException('Un compte existe déjà avec cette adresse email.');
      }
      throw error;
    }

    await this.auditService.record({
      userId: actorId,
      action: AuditAction.CREATE_USER,
      entityType: 'User',
      entityId: user.id,
      ipAddress,
      metadata: {
        email: user.email,
        role: user.role as UserRole,
      },
    });

    return user;
  }

  async updateUser(
    id: string,
    dto: UpdateUserDto,
    actorId: string,
    ipAddress?: string,
  ): Promise<PublicUser> {
    const target = await this.prisma.user.findUnique({
      where: { id },
      select: { id: true, email: true, displayName: true, role: true, isActive: true },
    });

    if (!target) {
      throw new NotFoundException('Utilisateur introuvable.');
    }

    const losesAdmin =
      dto.role !== undefined && dto.role !== target.role && target.role === 'ADMIN';
    const getsDeactivated = dto.isActive === false && target.isActive;

    // Un administrateur qui se rétrograde ou se désactive perdrait l'accès à
    // cette page dans la même requête, sans pouvoir revenir en arrière.
    if (id === actorId) {
      if (dto.role !== undefined && dto.role !== target.role) {
        throw new ForbiddenException('Vous ne pouvez pas modifier votre propre rôle.');
      }
      if (getsDeactivated) {
        throw new ForbiddenException('Vous ne pouvez pas désactiver votre propre compte.');
      }
    }

    // Retirer les droits du dernier administrateur actif rendrait toute
    // l'administration définitivement inaccessible.
    if (losesAdmin || (getsDeactivated && target.role === 'ADMIN')) {
      await this.assertNotLastActiveAdmin(target.id);
    }

    if (dto.email && dto.email !== target.email) {
      const emailOwner = await this.prisma.user.findUnique({
        where: { email: dto.email },
        select: { id: true },
      });
      if (emailOwner && emailOwner.id !== id) {
        throw new ConflictException('Un compte existe déjà avec cette adresse email.');
      }
    }

    let updated: PublicUser;
    try {
      updated = await this.prisma.user.update({
        where: { id },
        data: {
          displayName: dto.displayName,
          email: dto.email,
          role: dto.role,
          isActive: dto.isActive,
        },
        select: PUBLIC_USER_SELECT,
      });
    } catch (error) {
      if (this.isUniqueEmailViolation(error)) {
        throw new ConflictException('Un compte existe déjà avec cette adresse email.');
      }
      throw error;
    }

    // Seuls les champs réellement modifiés sont journalisés, pour que le
    // journal reste lisible et ne laisse pas croire à un changement absent.
    const changes: Record<string, unknown> = {};
    if (dto.displayName !== undefined && dto.displayName !== target.displayName) {
      changes.displayName = { from: target.displayName, to: dto.displayName };
    }
    if (dto.email !== undefined && dto.email !== target.email) {
      changes.email = { from: target.email, to: dto.email };
    }
    if (dto.role !== undefined && dto.role !== target.role) {
      changes.role = { from: target.role, to: dto.role };
    }
    if (dto.isActive !== undefined && dto.isActive !== target.isActive) {
      changes.isActive = { from: target.isActive, to: dto.isActive };
    }

    await this.auditService.record({
      userId: actorId,
      // Une désactivation est un retrait d'accès : elle mérite sa propre
      // action pour être repérable sans lire les métadonnées.
      action: getsDeactivated ? AuditAction.DEACTIVATE_USER : AuditAction.UPDATE_USER,
      entityType: 'User',
      entityId: id,
      ipAddress,
      metadata: { email: updated.email, changes },
    });

    return updated;
  }

  async resetPassword(
    id: string,
    password: string,
    actorId: string,
    ipAddress?: string,
  ): Promise<void> {
    const target = await this.prisma.user.findUnique({
      where: { id },
      select: { id: true, email: true },
    });

    if (!target) {
      throw new NotFoundException('Utilisateur introuvable.');
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_COST);

    await this.prisma.user.update({ where: { id }, data: { passwordHash } });

    await this.auditService.record({
      userId: actorId,
      action: AuditAction.RESET_PASSWORD,
      entityType: 'User',
      entityId: id,
      ipAddress,
      // Le mot de passe n'apparaît jamais ici : le journal d'audit est
      // consultable et ne doit contenir aucun secret exploitable.
      metadata: { email: target.email },
    });
  }

  async deleteUser(id: string, actorId: string, ipAddress?: string): Promise<void> {
    const target = await this.prisma.user.findUnique({
      where: { id },
      select: { id: true, email: true, role: true, isActive: true },
    });

    if (!target) {
      throw new NotFoundException('Utilisateur introuvable.');
    }

    if (id === actorId) {
      throw new ForbiddenException('Vous ne pouvez pas supprimer votre propre compte.');
    }

    if (target.role === 'ADMIN' && target.isActive) {
      await this.assertNotLastActiveAdmin(target.id);
    }

    // Ces quatre relations sont requises côté schéma : la suppression
    // échouerait sur une contrainte de clé étrangère, et surtout elle
    // effacerait le nom du technicien attaché à des documents ayant valeur
    // de preuve. La désactivation est la bonne réponse dans ce cas.
    const [documents, signedFiles, statusChanges, uploadTokens] = await Promise.all([
      this.prisma.document.count({ where: { createdById: id } }),
      this.prisma.signedFile.count({ where: { uploadedById: id } }),
      this.prisma.documentStatusHistory.count({ where: { changedById: id } }),
      this.prisma.mobileUploadToken.count({ where: { createdById: id } }),
    ]);

    const references = documents + signedFiles + statusChanges + uploadTokens;
    if (references > 0) {
      throw new ConflictException(
        `Ce compte est lié à ${references} enregistrement(s) documentaire(s) et ne peut pas être supprimé. ` +
          'Désactivez-le à la place : il conservera sa trace dans les documents déjà émis.',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      // Relations nullables : on détache au lieu de supprimer, pour ne pas
      // amputer le journal d'audit qui est append-only par conception.
      await tx.auditLog.updateMany({ where: { userId: id }, data: { userId: null } });
      await tx.applicationSetting.updateMany({
        where: { updatedById: id },
        data: { updatedById: null },
      });
      await tx.documentFile.updateMany({
        where: { uploadedById: id },
        data: { uploadedById: null },
      });
      await tx.user.delete({ where: { id } });
    });

    await this.auditService.record({
      userId: actorId,
      action: AuditAction.DELETE_USER,
      entityType: 'User',
      entityId: id,
      ipAddress,
      metadata: { email: target.email, role: target.role },
    });
  }

  /**
   * Refuse l'opération si `userId` est le dernier administrateur actif.
   * Sans ce garde-fou, l'application pourrait se retrouver sans aucun compte
   * capable de gérer les utilisateurs, sans recours par l'interface.
   */
  private async assertNotLastActiveAdmin(userId: string): Promise<void> {
    const otherActiveAdmins = await this.prisma.user.count({
      where: { role: 'ADMIN', isActive: true, id: { not: userId } },
    });

    if (otherActiveAdmins === 0) {
      throw new ForbiddenException(
        "Il doit rester au moins un administrateur actif. Nommez d'abord un autre administrateur.",
      );
    }
  }

  private isUniqueEmailViolation(error: unknown): boolean {
    return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
  }
}
