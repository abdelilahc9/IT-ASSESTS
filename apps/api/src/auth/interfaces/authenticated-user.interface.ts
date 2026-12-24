import { UserRole } from '../roles.enum';

export interface AuthenticatedUser {
  userId: string;
  email: string;
  displayName: string;
  role: UserRole;
}
