import { describe, it, expect } from "vitest";
import { buildSafetyMessages } from "../llm-client";

describe("buildSafetyMessages", () => {
  it("creates system and user messages for text-only input", () => {
    const messages = buildSafetyMessages("Train delayed by 90 minutes");

    expect(messages).toHaveLength(2);
    expect(messages[0].role).toBe("system");
    expect(messages[1].role).toBe("user");
    expect(typeof messages[1].content).toBe("string");
    expect(messages[1].content).toContain("Train delayed by 90 minutes");
  });

  it("includes image content when imageBase64 is provided", () => {
    const messages = buildSafetyMessages("Smoke detected", "en", "base64imagestring");

    expect(messages).toHaveLength(2);
    expect(Array.isArray(messages[1].content)).toBe(true);
    const content = messages[1].content as Array<{ type: string; text?: string; image_url?: { url: string } }>;
    expect(content[0].type).toBe("text");
    expect(content[0].text).toContain("Smoke detected");
    expect(content[1].type).toBe("image_url");
    expect(content[1].image_url?.url).toContain("data:image/jpeg;base64,base64imagestring");
  });

  it("starts with a system message", () => {
    const messages = buildSafetyMessages("Test");
    expect(messages[0].role).toBe("system");
  });

  it("includes incident text in user message", () => {
    const incidentText = "Signal failure at Platform 2";
    const messages = buildSafetyMessages(incidentText);
    const userContent = messages[1].content;
    expect(userContent).toContain(incidentText);
  });
});
