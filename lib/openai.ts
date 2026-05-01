import OpenAI from "openai";

export function hasOpenAIKey() {
  return Boolean(process.env.OPENAI_API_KEY);
}

export function getOpenAIClient() {
  if (!process.env.OPENAI_API_KEY) {
    return null;
  }

  return new OpenAI({
    apiKey: process.env.OPENAI_API_KEY
  });
}

export async function callOpenAIJSON<T extends object>(
  systemPrompt: string,
  userPayload: unknown,
  fallback: T
): Promise<T> {
  const client = getOpenAIClient();

  if (!client) {
    return fallback;
  }

  try {
    const response = await client.chat.completions.create({
      model: process.env.OPENAI_MODEL || "gpt-4o-mini",
      temperature: 0.35,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: JSON.stringify(userPayload, null, 2) }
      ]
    });

    const content = response.choices[0]?.message?.content;
    if (!content) {
      return fallback;
    }

    return JSON.parse(content) as T;
  } catch (error) {
    console.error("OpenAI JSON call failed", error);
    return fallback;
  }
}

export async function callOpenAIMultimodalJSON<T extends object>(
  systemPrompt: string,
  textPayload: string,
  imageDataUrls: string[],
  fallback: T
): Promise<T> {
  const client = getOpenAIClient();

  if (!client) {
    return fallback;
  }

  try {
    const content = [
      { type: "text", text: textPayload },
      ...imageDataUrls.slice(0, 4).map((url) => ({
        type: "image_url",
        image_url: { url }
      }))
    ];

    const response = await client.chat.completions.create({
      model: process.env.OPENAI_MODEL || "gpt-4o-mini",
      temperature: 0.25,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: content as never }
      ]
    });

    const message = response.choices[0]?.message?.content;
    if (!message) {
      return fallback;
    }

    return JSON.parse(message) as T;
  } catch (error) {
    console.error("OpenAI multimodal JSON call failed", error);
    return fallback;
  }
}
