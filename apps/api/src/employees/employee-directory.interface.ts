export interface EmployeeDirectoryEmployee {
  externalId: string;
  fullName: string;
  firstName?: string;
  lastName?: string;
  email: string;
  employeeNumber?: string;
  department?: string;
  jobTitle?: string;
  site?: string;
}

export interface IEmployeeDirectoryProvider {
  search(query: string): Promise<EmployeeDirectoryEmployee[]>;
  getById(externalId: string): Promise<EmployeeDirectoryEmployee | null>;
}

export const EMPLOYEE_DIRECTORY_PROVIDER = Symbol('EMPLOYEE_DIRECTORY_PROVIDER');
