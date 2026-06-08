import type { ChatCompletionMessageParam } from "openai/resources/chat/completions";
import { SAFETY_AGENT_SYSTEM_PROMPT } from "./prompts";

export type LlmClient = ReturnType<typeof createLlmClient>;

export function createLlmClient(apiKey: string) {
  return {
    apiKey,
    async complete(messages: ChatCompletionMessageParam[]): Promise<string> {
      const { default: OpenAI } = await import("openai");
      const openai = new OpenAI({ apiKey: this.apiKey });

      const response = await openai.chat.completions.create({
        model: "gpt-4o",
        messages,
        temperature: 0.1,
        max_tokens: 500,
        response_format: { type: "json_object" },
      });

      const content = response.choices[0]?.message?.content;
      if (!content) {
        throw new Error("Empty response from LLM");
      }

      return content.trim();
    },
  };
}

export function buildSafetyMessages(
  incidentText: string,
  imageBase64?: string
): ChatCompletionMessageParam[] {
  const messages: ChatCompletionMessageParam[] = [
    {
      role: "system",
      content: SAFETY_AGENT_SYSTEM_PROMPT,
    },
  ];

  if (imageBase64) {
    messages.push({
      role: "user",
      content: [
        {
          type: "text",
          text: `Analyze this railway incident: ${incidentText}`,
        },
        {
          type: "image_url",
          image_url: {
            url: `data:image/jpeg;base64,${imageBase64}`,
          },
        },
      ],
    });
  } else {
    messages.push({
      role: "user",
      content: `Analyze this railway incident report and return ONLY valid JSON:\n\n${incidentText}`,
    });
  }

  return messages;
}
