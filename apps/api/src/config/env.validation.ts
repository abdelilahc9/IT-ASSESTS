import { plainToInstance } from 'class-transformer';
import { IsEnum, IsIn, IsInt, IsOptional, IsString, Min, validateSync } from 'class-validator';

enum NodeEnv {
  Development = 'development',
  Production = 'production',
  Test = 'test',
}

enum AuthMode {
  Local = 'local',
  Entra = 'entra',
}

enum JiraMode {
  Mock = 'mock',
  Live = 'live',
}

enum EmployeeDirectoryMode {
  Mock = 'mock',
  Entra = 'entra',
}

enum StorageProviderType {
  Local = 'local',
  SharePoint = 'sharepoint',
  S3 = 's3',
}

enum EmailMode {
  Disabled = 'disabled',
  Mock = 'mock',
  Live = 'live',
}

/**
 * Déclaration stricte des variables d'environnement attendues par l'application.
 * Toute variable manquante ou invalide fait échouer le démarrage immédiatement
 * (fail-fast), plutôt que de laisser l'application démarrer dans un état
 * indéterminé.
 */
class EnvironmentVariables {
  @IsEnum(NodeEnv)
  @IsOptional()
  NODE_ENV: NodeEnv = NodeEnv.Development;

  @IsInt()
  @Min(1)
  PORT: number = 3001;

  @IsString()
  APP_URL: string;

  @IsString()
  WEB_URL: string;

  @IsString()
  DATABASE_URL: string;

  @IsEnum(AuthMode)
  AUTH_MODE: AuthMode;

  @IsString()
  JWT_SECRET: string;

  @IsString()
  @IsOptional()
  JWT_EXPIRES_IN = '8h';

  @IsEnum(JiraMode)
  JIRA_MODE: JiraMode;

  @IsEnum(EmployeeDirectoryMode)
  @IsOptional()
  EMPLOYEE_DIRECTORY_MODE: EmployeeDirectoryMode = EmployeeDirectoryMode.Mock;

  @IsString()
  @IsOptional()
  ENTRA_TENANT_ID?: string;

  @IsString()
  @IsOptional()
  ENTRA_CLIENT_ID?: string;

  @IsString()
  @IsOptional()
  ENTRA_CLIENT_SECRET?: string;

  @IsString()
  @IsOptional()
  JIRA_BASE_URL?: string;

  @IsIn([StorageProviderType.Local, StorageProviderType.SharePoint, StorageProviderType.S3])
  STORAGE_PROVIDER: StorageProviderType;

  @IsString()
  @IsOptional()
  STORAGE_LOCAL_PATH = './storage';

  @IsEnum(EmailMode)
  EMAIL_MODE: EmailMode;

  @IsInt()
  @IsOptional()
  RATE_LIMIT_TTL: number = 60;

  @IsInt()
  @IsOptional()
  RATE_LIMIT_MAX: number = 100;

  // URL par laquelle un smartphone du réseau local/professionnel peut
  // atteindre le backend, utilisée pour construire le lien encodé dans le
  // QR code de scan mobile. Jamais d'IP en dur dans le code : uniquement
  // cette variable.
  @IsString()
  @IsOptional()
  APP_PUBLIC_LOCAL_URL?: string;

  @IsInt()
  @Min(1)
  @IsOptional()
  MOBILE_UPLOAD_TOKEN_TTL_MINUTES: number = 20;

  @IsInt()
  @Min(1)
  @IsOptional()
  MOBILE_UPLOAD_MAX_FILE_SIZE_MB: number = 20;
}

export function validateEnvironment(config: Record<string, unknown>) {
  const validatedConfig = plainToInstance(EnvironmentVariables, config, {
    enableImplicitConversion: true,
  });
  const errors = validateSync(validatedConfig, {
    skipMissingProperties: false,
  });

  if (errors.length > 0) {
    const details = errors
      .map((error) => `${error.property}: ${Object.values(error.constraints ?? {}).join(', ')}`)
      .join('\n');
    throw new Error(`Configuration d'environnement invalide :\n${details}`);
  }
  if (
    validatedConfig.EMPLOYEE_DIRECTORY_MODE === EmployeeDirectoryMode.Entra &&
    (!validatedConfig.ENTRA_TENANT_ID ||
      !validatedConfig.ENTRA_CLIENT_ID ||
      !validatedConfig.ENTRA_CLIENT_SECRET)
  ) {
    throw new Error(
      'Configuration d’environnement invalide : EMPLOYEE_DIRECTORY_MODE=entra nécessite ENTRA_TENANT_ID, ENTRA_CLIENT_ID et ENTRA_CLIENT_SECRET.',
    );
  }

  return validatedConfig;
}
