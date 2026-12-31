import { BadRequestException, Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { mkdir, readFile, unlink, writeFile } from 'fs/promises';
import { dirname, isAbsolute, relative, resolve, sep, win32 } from 'path';
import { IStorageProvider } from './storage-provider.interface';

@Injectable()
export class LocalStorageProvider implements IStorageProvider, OnModuleInit {
  private readonly rootPath: string;

  constructor(configService: ConfigService) {
    this.rootPath = resolve(configService.get<string>('STORAGE_LOCAL_PATH', './storage'));
  }

  async onModuleInit(): Promise<void> {
    await mkdir(this.rootPath, { recursive: true });
  }

  async save(input: { relativePath: string; content: Buffer }): Promise<{ storagePath: string }> {
    const storagePath = input.relativePath.replace(/\\/g, '/');
    const filePath = this.resolvePath(storagePath);
    await mkdir(dirname(filePath), { recursive: true });
    await writeFile(filePath, input.content, { flag: 'wx' });
    return { storagePath };
  }

  async read(storagePath: string): Promise<Buffer> {
    const filePath = this.resolvePath(storagePath);
    try {
      return await readFile(filePath);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        throw new NotFoundException('Fichier introuvable dans le stockage.');
      }
      throw error;
    }
  }

  async delete(storagePath: string): Promise<void> {
    await unlink(this.resolvePath(storagePath));
  }

  private resolvePath(storagePath: string): string {
    const normalizedPath = storagePath.replace(/\\/g, '/');
    if (
      !storagePath ||
      storagePath.includes('\0') ||
      isAbsolute(storagePath) ||
      win32.isAbsolute(storagePath)
    ) {
      throw new BadRequestException('Chemin de stockage invalide.');
    }

    const filePath = resolve(this.rootPath, normalizedPath);
    const relativePath = relative(this.rootPath, filePath);
    if (
      !relativePath ||
      relativePath === '..' ||
      relativePath.startsWith(`..${sep}`) ||
      isAbsolute(relativePath)
    ) {
      throw new BadRequestException(
        'Le chemin de stockage doit rester dans le répertoire autorisé.',
      );
    }

    return filePath;
  }
}
