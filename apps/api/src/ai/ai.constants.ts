/**
 * Version of the AI layer's architecture itself (provider contract,
 * prompt/tool registry shapes) — not a model version, and not bumped
 * when a template or tool is added. Surfaced via GET /ai/health so a
 * client can tell which shape of the abstraction it's talking to.
 */
export const AI_LAYER_VERSION = '1.0.0';
