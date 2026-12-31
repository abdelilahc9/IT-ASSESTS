import { Injectable } from '@nestjs/common';
import { EmployeeDirectoryEmployee, IEmployeeDirectoryProvider } from './employee-directory.interface';

@Injectable()
export class MockEmployeeDirectoryProvider implements IEmployeeDirectoryProvider {
  private readonly employees: EmployeeDirectoryEmployee[] = [
    {
      externalId: 'mock-emp-001',
      fullName: 'Omar Mouad',
      firstName: 'Omar',
      lastName: 'Mouad',
      email: 'omar.mouad@example.com',
      employeeNumber: 'EMP-1001',
      department: 'IT Morocco',
      jobTitle: 'Software Engineer',
      site: 'Casablanca',
    },
    {
      externalId: 'mock-emp-002',
      fullName: 'Sara Bennani',
      firstName: 'Sara',
      lastName: 'Bennani',
      email: 'sara.bennani@example.com',
      employeeNumber: 'EMP-1002',
      department: 'Finance',
      jobTitle: 'Comptable',
      site: 'Casablanca',
    },
    {
      externalId: 'mock-emp-003',
      fullName: 'Yassine El Amrani',
      firstName: 'Yassine',
      lastName: 'El Amrani',
      email: 'yassine.elamrani@example.com',
      employeeNumber: 'EMP-1003',
      department: 'IT Morocco',
      jobTitle: 'IT Support',
      site: 'Rabat',
    },
  ];

  async search(query: string): Promise<EmployeeDirectoryEmployee[]> {
    const normalized = query.trim().toLocaleLowerCase();
    if (!normalized) return [];
    return this.employees.filter((employee) =>
      [
        employee.fullName,
        employee.email,
        employee.employeeNumber ?? '',
        employee.department ?? '',
      ]
        .join(' ')
        .toLocaleLowerCase()
        .includes(normalized),
    );
  }

  async getById(externalId: string): Promise<EmployeeDirectoryEmployee | null> {
    return this.employees.find((employee) => employee.externalId === externalId) ?? null;
  }
}
