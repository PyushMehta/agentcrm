import type { AiHealthResponse, AiProviderName } from '@agentcrm/types';

export class AiHealthResponseDto implements AiHealthResponse {
  provider!: AiProviderName;
  model!: string;
  streamingEnabled!: boolean;
  version!: string;
  providerConfigured!: boolean;
}
