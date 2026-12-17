async function openAiCompatible(url: string, apiKey: string, model: string, system: string, prompt: string) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Authorization": `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      messages: [{ role: "system", content: system }, { role: "user", content: prompt }],
      response_format: { type: "json_object" }
    })
  });
  if (!response.ok) throw new Error(`Provider returned ${response.status}`);
  const data = await response.json();
  return data.choices?.[0]?.message?.content || "";
}

export async function askProvider(provider: string, model: string, system: string, prompt: string) {
  if (provider === "groq") {
    return openAiCompatible("https://api.groq.com/openai/v1/chat/completions", process.env.GROQ_API_KEY || "", model, system, prompt);
  }
  if (provider === "openai") {
    return openAiCompatible("https://api.openai.com/v1/chat/completions", process.env.OPENAI_API_KEY || "", model, system, prompt);
  }
  if (provider === "mistral") {
    return openAiCompatible("https://api.mistral.ai/v1/chat/completions", process.env.MISTRAL_API_KEY || "", model, system, prompt);
  }
  if (provider === "openrouter") {
    return openAiCompatible("https://openrouter.ai/api/v1/chat/completions", process.env.OPENROUTER_API_KEY || "", model, system, prompt);
  }
  if (provider === "gemini") {
    const key = process.env.GEMINI_API_KEY || "";
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: "application/json" }
      })
    });
    if (!response.ok) throw new Error(`Provider returned ${response.status}`);
    const data = await response.json();
    return data.candidates?.[0]?.content?.parts?.[0]?.text || "";
  }
  if (provider === "anthropic") {
    const key = process.env.ANTHROPIC_API_KEY || "";
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": key,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json"
      },
      body: JSON.stringify({
        model,
        max_tokens: 1200,
        system,
        messages: [{ role: "user", content: prompt }]
      })
    });
    if (!response.ok) throw new Error(`Provider returned ${response.status}`);
    const data = await response.json();
    return data.content?.map((part: { text?: string }) => part.text || "").join("") || "";
  }
  throw new Error("Provider is not supported.");
}
