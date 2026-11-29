export default async function handler(req, res) {
  res.setHeader("Content-Type", "application/json");

  if (req.method !== "POST") {
    res.statusCode = 404;
    return res.end(JSON.stringify({ error: "Not found" }));
  }

  const KEY = process.env.GEMINI_API_KEY;
  const MODEL = process.env.GEMINI_MODEL || "gemini-3.8-flash";

  if (!KEY) {
    res.statusCode = 503;
    return res.end(JSON.stringify({ error: "GEMINI_API_KEY is not set" }));
  }

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    const { prompt, system } = body;

    const r = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${KEY}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system || "" }] },
          contents: [{ parts: [{ text: prompt || "" }] }],
        }),
      }
    );

    const j = await r.json();
    if (!r.ok) {
      res.statusCode = 502;
      return res.end(JSON.stringify({ error: j.error?.message || "upstream error" }));
    }

    const text = j.candidates?.[0]?.content?.parts?.map((p) => p.text).join("") || "";
    return res.end(JSON.stringify({ text }));
  } catch (err) {
    res.statusCode = 500;
    return res.end(JSON.stringify({ error: err.message || "Server error" }));
  }
}
