/**
 * Doit rester synchronisé avec l'enum UserRole du schema.prisma.
 */
export enum UserRole {
  ADMIN = 'ADMIN',
  IT_MANAGER = 'IT_MANAGER',
  IT_AGENT = 'IT_AGENT',
  VIEWER = 'VIEWER',
}
