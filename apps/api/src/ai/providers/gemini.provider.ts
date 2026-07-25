import { Injectable } from '@nestjs/common';
import type { AiProviderName } from '@agentcrm/types';
import { AiConfigService } from '../config/ai-config.service';
import { BaseAiProvider } from './base-ai-provider';

@Injectable()
export class GeminiProvider extends BaseAiProvider {
  readonly name: AiProviderName = 'gemini';

  constructor(config: AiConfigService) {
    super(config);
  }
}
