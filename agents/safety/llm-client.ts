import type { ChatCompletionMessageParam } from "groq-sdk/resources/chat/completions";
import { getSafetySystemPrompt } from "./prompts";
import { LLM_CONFIG, AGENT_NAME } from "./constants";
import type { Language } from "./types";

export interface LlmClientConfig {
  apiKey: string;
  model?: string;
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
  language?: Language;
}

export interface LlmCompletionResult {
  content: string;
  tokenUsage: {
    prompt: number;
    completion: number;
    total: number;
  };
  model: string;
}

export type LlmClient = ReturnType<typeof createLlmClient>;

export function createLlmClient(config: LlmClientConfig) {
  const model = config.model ?? LLM_CONFIG.DEFAULT_MODEL;
  const temperature = config.temperature ?? LLM_CONFIG.DEFAULT_TEMPERATURE;
  const maxTokens = config.maxTokens ?? LLM_CONFIG.DEFAULT_MAX_TOKENS;
  const timeoutMs = config.timeoutMs ?? LLM_CONFIG.TIMEOUT_MS;
  const language = config.language ?? "en";

  return {
    apiKey: config.apiKey,
    config: { model, temperature, maxTokens, timeoutMs, language },
    async complete(
      messages: ChatCompletionMessageParam[]
    ): Promise<LlmCompletionResult> {
      const { default: Groq } = await import("groq-sdk");
      const groq = new Groq({ apiKey: this.apiKey });

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), timeoutMs);

      try {
        const response = await groq.chat.completions.create(
          {
            model,
            messages,
            temperature,
            max_tokens: maxTokens,
            response_format: { type: "json_object" },
          },
          { signal: controller.signal }
        );

        const content = response.choices[0]?.message?.content;
        if (!content) {
          throw new Error("Empty response from LLM");
        }

        return {
          content: content.trim(),
          tokenUsage: {
            prompt: response.usage?.prompt_tokens ?? 0,
            completion: response.usage?.completion_tokens ?? 0,
            total: response.usage?.total_tokens ?? 0,
          },
          model: response.model,
        };
      } finally {
        clearTimeout(timeout);
      }
    },
  };
}

export function buildSafetyMessages(
  incidentText: string,
  language: Language = "en",
  imageBase64?: string
): ChatCompletionMessageParam[] {
  const systemPrompt = getSafetySystemPrompt(language);

  const textPrefix = "Analyze this railway incident report as a senior safety officer. Provide a detailed expert assessment:\n\n";
  const userContent = imageBase64
    ? [
        {
          type: "text" as const,
          text: `${textPrefix}${incidentText}\n\nAn image of the incident scene is also attached below. Use the visual evidence to enhance your assessment — identify visible hazards, crowd density, infrastructure damage, smoke/fire, or other observable safety risks. Corroborate visual findings with the textual report.`,
        },
        {
          type: "image_url" as const,
          image_url: {
            url: `data:image/jpeg;base64,${imageBase64}`,
          },
        },
      ]
    : `${textPrefix}${incidentText}`;

  const messages: ChatCompletionMessageParam[] = [
    {
      role: "system",
      content: systemPrompt,
    },
    {
      role: "user",
      content: userContent,
    },
  ];

  return messages;
}
