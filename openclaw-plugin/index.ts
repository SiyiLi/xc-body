import { definePluginEntry } from "openclaw/plugin-sdk/plugin-entry";

import {
  CompletionIntegration,
  parsePluginConfig,
  submitSummary,
} from "./core.ts";
import { DirectConversationService } from "./direct-conversation.ts";
import { registerCompletionHooks } from "./hooks.ts";
import {
  createAudioTranscriber,
  createProjectionCompleter,
} from "./projection-client.ts";

export default definePluginEntry({
  id: "xc-body-native",
  name: "XC Body Native Integration",
  description: "Connects OpenClaw conversation and expression to XC Body.",
  register(api) {
    let config: ReturnType<typeof parsePluginConfig>;
    try {
      config = parsePluginConfig(api.pluginConfig ?? {});
    } catch {
      api.logger.warn(
        "XC Body native integration is disabled by invalid configuration",
      );
      return;
    }
    const completeProjection = createProjectionCompleter({
      apiUrl: config.projectionApiUrl,
      model: config.projectionModel,
      apiKeyFile: config.projectionApiKeyFile,
      extraCaFile: config.localLlmCaFile,
      timeoutMs: config.timeoutMs,
    });
    const transcribeAudio = createAudioTranscriber({
      apiUrl: config.transcriptionApiUrl,
      model: config.transcriptionModel,
      apiKeyFile: config.transcriptionApiKeyFile,
      extraCaFile: config.localLlmCaFile,
      timeoutMs: Math.min(config.timeoutMs, 60_000),
    });
    const integration = new CompletionIntegration({
      complete: completeProjection,
      submit: (payload) => submitSummary(config, payload),
    });
    if (
      config.voiceUrl &&
      config.sessionKey &&
      config.telegramTarget
    ) {
      const directService = new DirectConversationService(api, {
        voiceUrl: config.voiceUrl,
        token: config.token,
        sessionKey: config.sessionKey,
        telegramTarget: config.telegramTarget,
        agentId: config.agentId,
        complete: completeProjection,
        transcribe: transcribeAudio,
        pollMs: config.pollMs,
        timeoutMs: config.timeoutMs,
      });
      api.registerService({
        id: "xc-body-direct-conversation",
        start() {
          directService.start();
        },
        async stop() {
          await directService.stop();
        },
      });
    }
    registerCompletionHooks(api, integration);
  },
});
