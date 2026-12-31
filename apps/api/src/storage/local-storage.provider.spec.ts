import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { mkdtemp, readFile, rm } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import { LocalStorageProvider } from './local-storage.provider';

describe('LocalStorageProvider', () => {
  let rootPath: string;
  let provider: LocalStorageProvider;
  let previousStoragePath: string | undefined;

  beforeEach(async () => {
    rootPath = await mkdtemp(join(tmpdir(), 'it-asset-storage-'));
    previousStoragePath = process.env.STORAGE_LOCAL_PATH;
    process.env.STORAGE_LOCAL_PATH = rootPath;
    provider = new LocalStorageProvider(new ConfigService({ STORAGE_LOCAL_PATH: rootPath }));
  });

  afterEach(async () => {
    if (previousStoragePath === undefined) {
      delete process.env.STORAGE_LOCAL_PATH;
    } else {
      process.env.STORAGE_LOCAL_PATH = previousStoragePath;
    }
    await rm(rootPath, { recursive: true, force: true });
  });

  it('saves and reads files under the configured storage root', async () => {
    const content = Buffer.from('test file');
    const result = await provider.save({
      relativePath: '2026/signed/document/file.pdf',
      content,
    });

    expect(result.storagePath).toBe('2026/signed/document/file.pdf');
    await expect(readFile(join(rootPath, result.storagePath))).resolves.toEqual(content);
    await expect(provider.read(result.storagePath)).resolves.toEqual(content);
  });

  it('rejects paths that escape the storage root', async () => {
    await expect(
      provider.save({ relativePath: '../outside.txt', content: Buffer.from('no') }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(provider.read('..\\outside.txt')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('reports missing files as not found', async () => {
    await expect(provider.read('missing.pdf')).rejects.toBeInstanceOf(NotFoundException);
  });
});
