import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { UsersService } from './users.service';
import { AuditAction } from '../audit/audit-action.enum';
import { UserRole } from '../auth/roles.enum';
import { CreateUserDto } from './dto/create-user.dto';

/**
 * Ces tests couvrent les garanties de sécurité du service : un email ne peut
 * pas être dupliqué, le mot de passe n'est jamais stocké en clair, et le hash
 * ne doit jamais figurer dans la réponse.
 */
describe('UsersService', () => {
  let prisma: any;
  let auditService: any;
  let service: UsersService;

  const createdUser = {
    id: 'user-1',
    email: 'nouveau@it-asset.local',
    displayName: 'Nouveau Compte',
    role: UserRole.IT_AGENT,
    isActive: true,
    authProvider: 'LOCAL',
    createdAt: new Date('2026-09-01T10:00:00Z'),
  };

  const dto: CreateUserDto = {
    email: 'nouveau@it-asset.local',
    displayName: 'Nouveau Compte',
    password: 'MotDePasse1!xyz',
    role: UserRole.IT_AGENT,
  };

  beforeEach(() => {
    prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue(createdUser),
        findMany: jest.fn().mockResolvedValue([createdUser]),
        update: jest.fn().mockResolvedValue(createdUser),
        delete: jest.fn().mockResolvedValue(createdUser),
        // Par défaut : d'autres administrateurs actifs existent, donc les
        // garde-fous anti-verrouillage ne se déclenchent pas.
        count: jest.fn().mockResolvedValue(2),
      },
      document: { count: jest.fn().mockResolvedValue(0) },
      signedFile: { count: jest.fn().mockResolvedValue(0) },
      documentStatusHistory: { count: jest.fn().mockResolvedValue(0) },
      mobileUploadToken: { count: jest.fn().mockResolvedValue(0) },
      auditLog: { updateMany: jest.fn() },
      applicationSetting: { updateMany: jest.fn() },
      documentFile: { updateMany: jest.fn() },
      $transaction: jest.fn(async (cb: any) =>
        cb({
          auditLog: { updateMany: jest.fn() },
          applicationSetting: { updateMany: jest.fn() },
          documentFile: { updateMany: jest.fn() },
          user: { delete: jest.fn() },
        }),
      ),
    };
    auditService = { record: jest.fn() };
    service = new UsersService(prisma, auditService);
  });

  /** Compte cible renvoyé par le `findUnique` de lecture préalable. */
  function mockTarget(overrides: Record<string, unknown> = {}) {
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-2',
      email: 'cible@it-asset.local',
      displayName: 'Cible',
      role: UserRole.IT_AGENT,
      isActive: true,
      ...overrides,
    });
  }

  it("refuse la création si l'email est déjà utilisé", async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'existant' });

    await expect(service.createUser(dto, 'admin-1')).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('stocke un hash bcrypt et jamais le mot de passe en clair', async () => {
    await service.createUser(dto, 'admin-1');

    const data = prisma.user.create.mock.calls[0][0].data;
    expect(data.passwordHash).not.toBe(dto.password);
    expect(data.passwordHash).toMatch(/^\$2[aby]\$/);
    expect(data).not.toHaveProperty('password');
  });

  it('ne renvoie jamais le hash du mot de passe', async () => {
    const result = await service.createUser(dto, 'admin-1');

    expect(result).not.toHaveProperty('passwordHash');
    const select = prisma.user.create.mock.calls[0][0].select;
    expect(select.passwordHash).toBeUndefined();
  });

  it('crée le compte en mode LOCAL sans entraObjectId', async () => {
    await service.createUser(dto, 'admin-1');

    const data = prisma.user.create.mock.calls[0][0].data;
    expect(data.authProvider).toBe('LOCAL');
    expect(data.entraObjectId).toBeUndefined();
  });

  it("trace la création dans le journal d'audit", async () => {
    await service.createUser(dto, 'admin-1', '10.0.0.5');

    expect(auditService.record).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'admin-1',
        action: AuditAction.CREATE_USER,
        entityType: 'User',
        entityId: createdUser.id,
        ipAddress: '10.0.0.5',
        metadata: expect.objectContaining({ email: createdUser.email }),
      }),
    );
  });

  it('convertit une violation de contrainte unique en conflit', async () => {
    // Cas de course : deux créations simultanées passent la vérification
    // préalable, seule la contrainte Postgres arbitre.
    prisma.user.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('unique', {
        code: 'P2002',
        clientVersion: '5.0.0',
      }),
    );

    await expect(service.createUser(dto, 'admin-1')).rejects.toBeInstanceOf(ConflictException);
  });

  it('expose la liste sans le hash de mot de passe', async () => {
    await service.listUsers();

    const select = prisma.user.findMany.mock.calls[0][0].select;
    expect(select.passwordHash).toBeUndefined();
    expect(select.email).toBe(true);
  });

  describe('updateUser', () => {
    it('modifie les champs transmis et laisse les autres intacts', async () => {
      mockTarget();

      await service.updateUser('user-2', { displayName: 'Nouveau Nom' }, 'admin-1');

      const data = prisma.user.update.mock.calls[0][0].data;
      expect(data.displayName).toBe('Nouveau Nom');
      expect(data.email).toBeUndefined();
      expect(data.role).toBeUndefined();
      expect(data.isActive).toBeUndefined();
    });

    it('refuse un compte inexistant', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(
        service.updateUser('inconnu', { displayName: 'X' }, 'admin-1'),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('empêche un administrateur de modifier son propre rôle', async () => {
      // Sinon il perdrait l'accès à l'administration dans la même requête.
      mockTarget({ id: 'admin-1', role: UserRole.ADMIN });

      await expect(
        service.updateUser('admin-1', { role: UserRole.VIEWER }, 'admin-1'),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('empêche un administrateur de désactiver son propre compte', async () => {
      mockTarget({ id: 'admin-1', role: UserRole.ADMIN });

      await expect(
        service.updateUser('admin-1', { isActive: false }, 'admin-1'),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('refuse de rétrograder le dernier administrateur actif', async () => {
      mockTarget({ id: 'admin-2', role: UserRole.ADMIN });
      prisma.user.count.mockResolvedValue(0); // aucun autre ADMIN actif

      await expect(
        service.updateUser('admin-2', { role: UserRole.IT_AGENT }, 'admin-1'),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('refuse de désactiver le dernier administrateur actif', async () => {
      mockTarget({ id: 'admin-2', role: UserRole.ADMIN });
      prisma.user.count.mockResolvedValue(0);

      await expect(
        service.updateUser('admin-2', { isActive: false }, 'admin-1'),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('autorise la rétrogradation si un autre administrateur actif subsiste', async () => {
      mockTarget({ id: 'admin-2', role: UserRole.ADMIN });
      prisma.user.count.mockResolvedValue(1);

      await service.updateUser('admin-2', { role: UserRole.IT_AGENT }, 'admin-1');

      expect(prisma.user.update).toHaveBeenCalled();
    });

    it('refuse un email déjà utilisé par un autre compte', async () => {
      mockTarget();
      prisma.user.findUnique
        .mockResolvedValueOnce({
          id: 'user-2',
          email: 'cible@it-asset.local',
          displayName: 'Cible',
          role: UserRole.IT_AGENT,
          isActive: true,
        })
        .mockResolvedValueOnce({ id: 'autre-compte' });

      await expect(
        service.updateUser('user-2', { email: 'pris@it-asset.local' }, 'admin-1'),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('journalise une désactivation avec sa propre action', async () => {
      mockTarget();

      await service.updateUser('user-2', { isActive: false }, 'admin-1');

      expect(auditService.record).toHaveBeenCalledWith(
        expect.objectContaining({ action: AuditAction.DEACTIVATE_USER }),
      );
    });

    it('journalise les valeurs avant et après modification', async () => {
      mockTarget();

      await service.updateUser('user-2', { role: UserRole.IT_MANAGER }, 'admin-1');

      const entry = auditService.record.mock.calls[0][0];
      expect(entry.action).toBe(AuditAction.UPDATE_USER);
      expect(entry.metadata.changes.role).toEqual({
        from: UserRole.IT_AGENT,
        to: UserRole.IT_MANAGER,
      });
    });
  });

  describe('resetPassword', () => {
    it('enregistre un hash bcrypt et jamais le mot de passe en clair', async () => {
      mockTarget();

      await service.resetPassword('user-2', 'NouveauMdp1!ok', 'admin-1');

      const data = prisma.user.update.mock.calls[0][0].data;
      expect(data.passwordHash).toMatch(/^\$2[aby]\$/);
      expect(data.passwordHash).not.toBe('NouveauMdp1!ok');
    });

    it("n'écrit jamais le mot de passe dans le journal d'audit", async () => {
      mockTarget();

      await service.resetPassword('user-2', 'NouveauMdp1!ok', 'admin-1');

      const serialized = JSON.stringify(auditService.record.mock.calls[0][0]);
      expect(serialized).not.toContain('NouveauMdp1!ok');
      expect(auditService.record).toHaveBeenCalledWith(
        expect.objectContaining({ action: AuditAction.RESET_PASSWORD }),
      );
    });

    it('refuse un compte inexistant', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(
        service.resetPassword('inconnu', 'NouveauMdp1!ok', 'admin-1'),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('deleteUser', () => {
    it('supprime un compte sans aucune trace documentaire', async () => {
      mockTarget();

      await service.deleteUser('user-2', 'admin-1');

      expect(prisma.$transaction).toHaveBeenCalled();
      expect(auditService.record).toHaveBeenCalledWith(
        expect.objectContaining({ action: AuditAction.DELETE_USER }),
      );
    });

    it('refuse la suppression de son propre compte', async () => {
      mockTarget({ id: 'admin-1', role: UserRole.ADMIN });

      await expect(service.deleteUser('admin-1', 'admin-1')).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('refuse la suppression du dernier administrateur actif', async () => {
      mockTarget({ id: 'admin-2', role: UserRole.ADMIN });
      prisma.user.count.mockResolvedValue(0);

      await expect(service.deleteUser('admin-2', 'admin-1')).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });

    it('refuse la suppression si le compte a créé des documents', async () => {
      // Le nom du technicien figure sur des documents ayant valeur de preuve :
      // la désactivation est la seule option correcte.
      mockTarget();
      prisma.document.count.mockResolvedValue(3);

      await expect(service.deleteUser('user-2', 'admin-1')).rejects.toBeInstanceOf(
        ConflictException,
      );
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('refuse la suppression si le compte a téléversé un document signé', async () => {
      mockTarget();
      prisma.signedFile.count.mockResolvedValue(1);

      await expect(service.deleteUser('user-2', 'admin-1')).rejects.toBeInstanceOf(
        ConflictException,
      );
    });

    it('refuse la suppression si le compte a changé un statut de document', async () => {
      mockTarget();
      prisma.documentStatusHistory.count.mockResolvedValue(1);

      await expect(service.deleteUser('user-2', 'admin-1')).rejects.toBeInstanceOf(
        ConflictException,
      );
    });

    it("détache les lignes d'audit au lieu de les supprimer", async () => {
      // La table d'audit est append-only : elle ne doit jamais perdre de ligne.
      mockTarget();
      const tx = {
        auditLog: { updateMany: jest.fn() },
        applicationSetting: { updateMany: jest.fn() },
        documentFile: { updateMany: jest.fn() },
        user: { delete: jest.fn() },
      };
      prisma.$transaction.mockImplementation(async (cb: any) => cb(tx));

      await service.deleteUser('user-2', 'admin-1');

      expect(tx.auditLog.updateMany).toHaveBeenCalledWith({
        where: { userId: 'user-2' },
        data: { userId: null },
      });
      expect(tx.user.delete).toHaveBeenCalledWith({ where: { id: 'user-2' } });
    });

    it('refuse un compte inexistant', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(service.deleteUser('inconnu', 'admin-1')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });
});
