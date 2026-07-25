import { Module } from '@nestjs/common';
import { AiController } from './ai.controller';
import { AiService } from './ai.service';
import { AiConfigService } from './config/ai-config.service';
import { ModelRouterService } from './model-router/model-router.service';
import { OpenAiProvider } from './providers/openai.provider';
import { ClaudeProvider } from './providers/claude.provider';
import { GeminiProvider } from './providers/gemini.provider';
import { LocalModelProvider } from './providers/local-model.provider';
import { PromptRegistryService } from './prompts/prompt-registry.service';
import { PromptBuilderService } from './prompts/prompt-builder.service';
import { ToolRegistryService } from './tools/tool-registry.service';

/**
 * The AI Foundation (Sprint 6). Every provider is registered here
 * regardless of which one is active — ModelRouterService picks one at
 * call time from AiConfigService, so no other module's DI wiring needs
 * to change when AI_PROVIDER changes.
 *
 * Exports AiService (the only thing a future business module should
 * inject) plus the two registries, so a future Developer Mode admin
 * module can list templates/tools without reaching into this module's
 * internals.
 */
@Module({
  controllers: [AiController],
  providers: [
    AiConfigService,
    OpenAiProvider,
    ClaudeProvider,
    GeminiProvider,
    LocalModelProvider,
    ModelRouterService,
    PromptRegistryService,
    PromptBuilderService,
    ToolRegistryService,
    AiService,
  ],
  exports: [
    AiService,
    PromptRegistryService,
    PromptBuilderService,
    ToolRegistryService,
  ],
})
export class AiModule {}
