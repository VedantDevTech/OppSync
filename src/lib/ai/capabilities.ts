import {
  getModelQuotaSpec,
  resolveModelForTier,
} from "@/lib/ai/model-config";
import type { AiModelTier, ModelCapabilities } from "@/types/ai";

/**
 * Capability matrix informed by OppSync free-tier quotas and live probe results:
 * - Gemini 3.5 Flash Lite: Primary (`15 RPM`, `250K TPM`, `500 RPD`, `0` grounding RPD)
 * - Gemini 3.1 Flash Lite: Secondary (`15 RPM`, `250K TPM`, `500 RPD`, `0` grounding RPD)
 * - Gemini 4 Hydrogen / 3.8 Flash: Advanced Reasoning (`5 RPM`, `250K TPM`, `20 RPD`)
 * - Gemini 2.5 Flash Lite / 2.5 Flash: Legacy Search candidate (`1,500` grounding RPD nominal, `20 RPD` model cap, `404`/`429` handled cleanly)
 * - Gemini 4 Neon / Carbon / Argon: Blocked (`0` free-tier quota)
 */
const MODEL_CAPABILITY_REGISTRY: Record<
  string,
  Omit<ModelCapabilities, "id" | "tier" | "quotas">
> = {
  "gemini-3.5-flash-lite": {
    textInput: true,
    imageInput: true,
    pdfInput: true,
    videoInput: false,
    structuredOutput: true,
    googleSearch: false,
    urlContext: false,
    functionCalling: true,
  },
  "gemini-3.1-flash-lite": {
    textInput: true,
    imageInput: true,
    pdfInput: true,
    videoInput: false,
    structuredOutput: true,
    googleSearch: false,
    urlContext: false,
    functionCalling: true,
  },
  "gemini-4-hydrogen": {
    textInput: true,
    imageInput: true,
    pdfInput: true,
    videoInput: true,
    structuredOutput: true,
    googleSearch: false,
    urlContext: true,
    functionCalling: true,
  },
  "gemini-3.8-flash": {
    textInput: true,
    imageInput: true,
    pdfInput: true,
    videoInput: true,
    structuredOutput: true,
    googleSearch: false,
    urlContext: true,
    functionCalling: true,
  },
  "gemini-3.6-flash": {
    textInput: true,
    imageInput: true,
    pdfInput: true,
    videoInput: true,
    structuredOutput: true,
    googleSearch: false,
    urlContext: false,
    functionCalling: true,
  },
  "gemini-3-flash": {
    textInput: true,
    imageInput: true,
    pdfInput: true,
    videoInput: true,
    structuredOutput: true,
    googleSearch: false,
    urlContext: false,
    functionCalling: true,
  },
  "gemini-2.5-flash-lite": {
    textInput: true,
    imageInput: true,
    pdfInput: true,
    videoInput: false,
    structuredOutput: true,
    googleSearch: true,
    urlContext: false,
    functionCalling: true,
  },
  "gemini-2.5-flash": {
    textInput: true,
    imageInput: true,
    pdfInput: true,
    videoInput: true,
    structuredOutput: true,
    googleSearch: true,
    urlContext: true,
    functionCalling: true,
  },
};

export function getCapabilitiesForModel(
  modelId: string,
  tier: AiModelTier = "balanced"
): ModelCapabilities {
  const known = MODEL_CAPABILITY_REGISTRY[modelId];
  const quotas = getModelQuotaSpec(modelId);

  if (known) {
    return { id: modelId, tier, ...known, quotas };
  }

  return {
    id: modelId,
    tier,
    textInput: true,
    imageInput: !modelId.includes("tts"),
    pdfInput: !modelId.includes("tts"),
    videoInput: !modelId.includes("lite") && !modelId.includes("tts"),
    structuredOutput: true,
    googleSearch: modelId.startsWith("gemini-2"),
    urlContext: !modelId.includes("lite") && !modelId.includes("tts"),
    functionCalling: true,
    quotas,
  };
}

export function getAllConfiguredModelCapabilities(): ModelCapabilities[] {
  const tiers: AiModelTier[] = [
    "balanced",
    "secondary",
    "reasoning",
    "search",
    "fast",
  ];
  const seen = new Set<string>();
  const out: ModelCapabilities[] = [];
  for (const tier of tiers) {
    const id = resolveModelForTier(tier);
    const key = `${tier}:${id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(getCapabilitiesForModel(id, tier));
  }
  return out;
}

export function getCatalogAvailableModels(): ModelCapabilities[] {
  return [
    getCapabilitiesForModel("gemini-3.5-flash-lite", "balanced"),
    getCapabilitiesForModel("gemini-3.1-flash-lite", "secondary"),
    getCapabilitiesForModel("gemini-4-hydrogen", "reasoning"),
    getCapabilitiesForModel("gemini-3.8-flash", "reasoning"),
    getCapabilitiesForModel("gemini-3.6-flash", "reasoning"),
    getCapabilitiesForModel("gemini-3-flash", "reasoning"),
    getCapabilitiesForModel("gemini-2.5-flash-lite", "search"),
    getCapabilitiesForModel("gemini-2.5-flash", "search"),
  ];
}

export function selectModelWithCapability(
  required: Array<keyof Omit<ModelCapabilities, "id" | "tier" | "quotas">>,
  preferredTier: AiModelTier = "balanced"
): ModelCapabilities {
  const order: AiModelTier[] = [
    preferredTier,
    "balanced",
    "secondary",
    "fast",
    "reasoning",
    "search",
  ];

  const seen = new Set<string>();
  for (const tier of order) {
    const id = resolveModelForTier(tier);
    if (seen.has(id)) continue;
    seen.add(id);

    const caps = getCapabilitiesForModel(id, tier);
    if (caps.quotas?.zeroFreeTierQuota) continue;
    if (required.every((cap) => Boolean(caps[cap]))) {
      return caps;
    }
  }

  return getCapabilitiesForModel(resolveModelForTier("balanced"), "balanced");
}
