export default async function handler(req, res) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");

  if (req.method !== "POST") {
    res.statusCode = 405;
    return res.end(JSON.stringify({ error: "Method not allowed" }));
  }

  const KEY = process.env.GEMINI_API_KEY;
  if (!KEY) {
    res.statusCode = 503;
    return res.end(JSON.stringify({ error: "GEMINI_API_KEY is not set in Vercel" }));
  }

  try {
    let body = {};
    if (typeof req.body === "string") {
      try {
        body = JSON.parse(req.body || "{}");
      } catch (_) {
        body = {};
      }
    } else if (req.body && typeof req.body === "object") {
      body = req.body;
    }

    const prompt = String(body.prompt || "").trim();
    if (!prompt) {
      res.statusCode = 400;
      return res.end(JSON.stringify({ error: "يرجى كتابة وصف للصورة أولاً." }));
    }

    let lastErr = "تعذر توليد الصورة من نماذج Gemini.";

    // 1) محاولة Imagen 3
    try {
      const r1 = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/imagen-3.0-generate-002:predict?key=${encodeURIComponent(KEY)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            instances: [{ prompt }],
            parameters: { sampleCount: 1 },
          }),
        }
      );
      const raw1 = await r1.text();
      let d1 = {};
      try {
        d1 = JSON.parse(raw1);
      } catch (_) {}

      const b64 = d1.predictions?.[0]?.bytesBase64Encoded;
      const mime = d1.predictions?.[0]?.mimeType || "image/png";
      if (r1.ok && b64) {
        return res.end(JSON.stringify({ imageUrl: `data:${mime};base64,${b64}` }));
      }
      if (d1.error?.message) lastErr = d1.error.message;
    } catch (e1) {
      lastErr = e1.message || lastErr;
    }

    // 2) محاولة gemini-2.5-flash-image
    try {
      const r2 = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent?key=${encodeURIComponent(KEY)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseModalities: ["IMAGE", "TEXT"] },
          }),
        }
      );
      const raw2 = await r2.text();
      let d2 = {};
      try {
        d2 = JSON.parse(raw2);
      } catch (_) {}

      const parts = d2.candidates?.[0]?.content?.parts || [];
      const imgPart = parts.find((p) => p.inlineData && p.inlineData.data);
      if (r2.ok && imgPart) {
        const mime2 = imgPart.inlineData.mimeType || "image/png";
        return res.end(
          JSON.stringify({ imageUrl: `data:${mime2};base64,${imgPart.inlineData.data}` })
        );
      }
      if (d2.error?.message) lastErr = d2.error.message;
    } catch (e2) {
      lastErr = e2.message || lastErr;
    }

    // 3) بديل احتياطي سريع إذا لم يكن توليد الصور مفعلاً في مفتاح Gemini
    try {
      const pollUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?nologo=true`;
      const r3 = await fetch(pollUrl);
      if (r3.ok) {
        const arrBuf = await r3.arrayBuffer();
        const b64_3 = Buffer.from(arrBuf).toString("base64");
        const ct = r3.headers.get("content-type") || "image/jpeg";
        if (b64_3.length > 500) {
          return res.end(JSON.stringify({ imageUrl: `data:${ct};base64,${b64_3}` }));
        }
      }
    } catch (_) {}

    res.statusCode = 502;
    return res.end(JSON.stringify({ error: lastErr }));
  } catch (err) {
    res.statusCode = 500;
    return res.end(JSON.stringify({ error: err?.message || "Server error" }));
  }
}
