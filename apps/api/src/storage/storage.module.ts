import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { LocalStorageProvider } from './local-storage.provider';
import { IStorageProvider, STORAGE_PROVIDER } from './storage-provider.interface';

@Module({
  imports: [ConfigModule],
  providers: [
    LocalStorageProvider,
    {
      provide: STORAGE_PROVIDER,
      useFactory: (
        configService: ConfigService,
        localStorageProvider: LocalStorageProvider,
      ): IStorageProvider => {
        const provider = configService.get<string>('STORAGE_PROVIDER');
        if (provider !== 'local') {
          throw new Error(
            `STORAGE_PROVIDER="${provider}" is not implemented. Configure STORAGE_PROVIDER=local.`,
          );
        }
        return localStorageProvider;
      },
      inject: [ConfigService, LocalStorageProvider],
    },
  ],
  exports: [STORAGE_PROVIDER],
})
export class StorageModule {}
