export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.statusCode = 404;
    res.setHeader("Content-Type", "application/json");
    return res.end(JSON.stringify({ error: "Not found" }));
  }

  const KEY = process.env.GEMINI_API_KEY;
  const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

  if (!KEY) {
    res.statusCode = 503;
    res.setHeader("Content-Type", "application/json");
    return res.end(JSON.stringify({ error: "GEMINI_API_KEY is not set" }));
  }

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    const { prompt, system, stream = true } = body;

    const creatorRule =
      "إذا سألك أي شخص عن من صممك أو طورك أو أنشأك (بالعربي أو الإنجليزي)، أجب دائماً وبوضوح: المهندس طه اكريميد.";
    const combinedSystem = [creatorRule, system].filter(Boolean).join("\n\n");

    const payload = {
      systemInstruction: { parts: [{ text: combinedSystem }] },
      contents: [{ parts: [{ text: prompt || "" }] }],
      generationConfig: {
        maxOutputTokens: 320,
        temperature: 0.6,
        thinkingConfig: {
          thinkingBudget: 0,
        },
      },
    };

    if (!stream) {
      res.setHeader("Content-Type", "application/json");
      const r = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${KEY}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const j = await r.json();
      if (!r.ok) {
        res.statusCode = 502;
        return res.end(JSON.stringify({ error: j.error?.message || "upstream error" }));
      }
      const text = j.candidates?.[0]?.content?.parts?.map((p) => p.text).join("") || "";
      return res.end(JSON.stringify({ text }));
    }

    const upstream = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:streamGenerateContent?alt=sse&key=${KEY}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }
    );

    if (!upstream.ok || !upstream.body) {
      const errJson = await upstream.json().catch(() => ({}));
      res.statusCode = 502;
      res.setHeader("Content-Type", "application/json");
      return res.end(JSON.stringify({ error: errJson.error?.message || "upstream stream error" }));
    }

    res.statusCode = 200;
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");

    const reader = upstream.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) continue;
        const jsonStr = trimmed.slice(5).trim();
        if (!jsonStr || jsonStr === "[DONE]") continue;

        try {
          const parsed = JSON.parse(jsonStr);
          const chunk =
            parsed.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
          if (chunk) {
            res.write(`data: ${JSON.stringify({ chunk })}\n\n`);
          }
        } catch {
          // تجاهل الأسطر غير المكتملة وانتظار بقية البايتات
        }
      }
    }

    res.write("data: [DONE]\n\n");
    return res.end();
  } catch (err) {
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json");
    return res.end(JSON.stringify({ error: err.message || "Server error" }));
  }
}
