import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JIRA_PROVIDER } from './interfaces/jira-provider.interface';
import { MockJiraProvider } from './providers/mock-jira.provider';
import { LiveJiraProvider } from './providers/live-jira.provider';
import { JiraService } from './jira.service';

/**
 * Seul module autorisé à connaître l'existence de Jira.
 * Le choix entre Mock et Live se fait exclusivement via JIRA_MODE.
 */
@Module({
  imports: [ConfigModule],
  providers: [
    MockJiraProvider,
    LiveJiraProvider,
    {
      provide: JIRA_PROVIDER,
      useFactory: (
        configService: ConfigService,
        mockProvider: MockJiraProvider,
        liveProvider: LiveJiraProvider,
      ) => {
        const mode = configService.get<string>('JIRA_MODE', 'mock');
        return mode === 'live' ? liveProvider : mockProvider;
      },
      inject: [ConfigService, MockJiraProvider, LiveJiraProvider],
    },
    JiraService,
  ],
  exports: [JiraService],
})
export class JiraModule {}
