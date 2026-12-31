import { ServiceUnavailableException } from '@nestjs/common';
import { EntraEmployeeDirectoryProvider } from './entra-employee-directory.provider';

describe('EntraEmployeeDirectoryProvider', () => {
  const config = {
    get: jest.fn((key: string) => {
      const values: Record<string, string> = {
        ENTRA_TENANT_ID: 'tenant-id',
        ENTRA_CLIENT_ID: 'client-id',
        ENTRA_CLIENT_SECRET: 'client-secret',
      };
      return values[key];
    }),
  };
  let provider: EntraEmployeeDirectoryProvider;
  let fetchSpy: jest.SpyInstance;

  beforeEach(() => {
    provider = new EntraEmployeeDirectoryProvider(config as any);
    fetchSpy = jest.spyOn(global, 'fetch');
  });

  afterEach(() => {
    fetchSpy.mockRestore();
  });

  it('does not query Graph for short search terms', async () => {
    await expect(provider.search(' a ')).resolves.toEqual([]);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('retrieves and maps enabled employees from Entra Graph', async () => {
    fetchSpy
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ access_token: 'test-token', expires_in: 3600 }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            value: [
              {
                id: 'entra-123',
                displayName: 'Jean Dupont',
                givenName: 'Jean',
                surname: 'Dupont',
                mail: 'jean.dupont@example.com',
                employeeId: 'EMP-123',
                department: 'IT',
                jobTitle: 'Technicien',
                officeLocation: 'Casablanca',
                accountEnabled: true,
              },
              {
                id: 'disabled-user',
                displayName: 'Disabled User',
                mail: 'disabled@example.com',
                accountEnabled: false,
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );

    await expect(provider.search('Jean')).resolves.toEqual([
      {
        externalId: 'entra-123',
        fullName: 'Jean Dupont',
        firstName: 'Jean',
        lastName: 'Dupont',
        email: 'jean.dupont@example.com',
        employeeNumber: 'EMP-123',
        department: 'IT',
        jobTitle: 'Technicien',
        site: 'Casablanca',
      },
    ]);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    const usersUrl = new URL(String(fetchSpy.mock.calls[1][0]));
    expect(usersUrl.searchParams.get('$filter')).toContain("startswith(displayName,'Jean')");
    expect(usersUrl.searchParams.get('$filter')).not.toContain('employeeId');
  });

  it('searches employee IDs as exact values rather than partial directory filters', async () => {
    fetchSpy
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ access_token: 'test-token', expires_in: 3600 }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ value: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            value: [
              {
                id: 'entra-123',
                displayName: 'Jean Dupont',
                mail: 'jean.dupont@example.com',
                employeeId: 'EMP-123',
                accountEnabled: true,
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );

    await expect(provider.search('EMP-123')).resolves.toHaveLength(1);
    const employeeIdUrl = new URL(String(fetchSpy.mock.calls[2][0]));
    expect(employeeIdUrl.searchParams.get('$filter')).toBe(
      "accountEnabled eq true and employeeId eq 'EMP-123'",
    );
  });

  it('returns a clear service error when Graph authentication fails', async () => {
    fetchSpy.mockResolvedValueOnce(new Response('unauthorized', { status: 401 }));
    await expect(provider.search('Jean')).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
