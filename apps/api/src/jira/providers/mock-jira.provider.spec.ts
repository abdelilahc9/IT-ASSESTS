import { MockJiraProvider } from './mock-jira.provider';

describe('MockJiraProvider', () => {
  let provider: MockJiraProvider;

  beforeEach(() => {
    provider = new MockJiraProvider();
  });

  it('trouve un employé par une recherche partielle insensible à la casse', async () => {
    const results = await provider.searchEmployees('omar');
    expect(results).toHaveLength(1);
    expect(results[0].fullName).toBe('Omar Mouad');
  });

  it('retourne une liste vide si aucun employé ne correspond', async () => {
    const results = await provider.searchEmployees('inexistant-xyz');
    expect(results).toHaveLength(0);
  });

  it('retourne les assets affectés à un employé donné', async () => {
    const assets = await provider.getAssetsByEmployee('mock-emp-001');
    expect(assets.length).toBeGreaterThanOrEqual(3);
    expect(assets.every((a) => a.assignedToAccountId === 'mock-emp-001')).toBe(true);
  });

  it('retourne un tableau vide pour un employé sans matériel', async () => {
    const assets = await provider.getAssetsByEmployee('mock-emp-002');
    expect(assets).toEqual([]);
  });

  it('recherche un asset par numéro de série via searchAssets', async () => {
    const assets = await provider.searchAssets('DP566F4');
    expect(assets).toHaveLength(1);
    expect(assets[0].serialNumber).toBe('DP566F4');
  });

  it("getAsset renvoie null si l'asset est introuvable", async () => {
    const asset = await provider.getAsset('does-not-exist');
    expect(asset).toBeNull();
  });
});
