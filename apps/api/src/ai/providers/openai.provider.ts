import { Injectable } from '@nestjs/common';
import type { AiProviderName } from '@agentcrm/types';
import { AiConfigService } from '../config/ai-config.service';
import { BaseAiProvider } from './base-ai-provider';

@Injectable()
export class OpenAiProvider extends BaseAiProvider {
  readonly name: AiProviderName = 'openai';

  constructor(config: AiConfigService) {
    super(config);
  }
}
