export default async function handler(req, res) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");

  if (req.method !== "POST") {
    res.statusCode = 405;
    return res.end(JSON.stringify({ error: "Method not allowed" }));
  }

  const HF_TOKEN = process.env.HF_TOKEN;
  if (!HF_TOKEN) {
    res.statusCode = 503;
    return res.end(JSON.stringify({ error: "HF_TOKEN غير موجود في Vercel" }));
  }

  try {
    let body = req.body;
    if (!body) {
      const chunks = [];
      for await (const chunk of req) {
        chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
      }
      const raw = Buffer.concat(chunks).toString("utf8");
      body = raw ? JSON.parse(raw) : {};
    } else if (typeof body === "string") {
      body = body ? JSON.parse(body) : {};
    }

    const prompt = String(body?.prompt || body?.inputs || body?.text || "").trim();
    if (!prompt) {
      res.statusCode = 400;
      return res.end(JSON.stringify({ error: "اكتب وصف الصورة أولاً" }));
    }

    const models = [
      "black-forest-labs/FLUX.1-schnell",
      "stabilityai/stable-diffusion-xl-base-1.0",
    ];

    let lastError = "تعذر توليد الصورة";

    for (const model of models) {
      const resp = await fetch("https://router.huggingface.co/v1/images/generations", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${HF_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          prompt,
          n: 1,
          size: "1024x1024",
        }),
      });

      const text = await resp.text();
      let data = null;
      try {
        data = JSON.parse(text);
      } catch (_) {}

      if (resp.ok && data) {
        const b64 = data?.data?.[0]?.b64_json;
        if (b64) {
          return res.end(JSON.stringify({ imageUrl: `data:image/png;base64,${b64}` }));
        }
        const url = data?.data?.[0]?.url;
        if (url) {
          return res.end(JSON.stringify({ imageUrl: url }));
        }
      }

      lastError =
        data?.error?.message ||
        data?.error ||
        text.slice(0, 220) ||
        `HTTP ${resp.status}`;

      if (resp.status !== 400 && resp.status !== 404 && resp.status !== 422) {
        break;
      }
    }

    res.statusCode = 502;
    return res.end(JSON.stringify({ error: lastError }));
  } catch (err) {
    res.statusCode = 500;
    return res.end(JSON.stringify({ error: err?.message || "خطأ داخلي في السيرفر" }));
  }
}
