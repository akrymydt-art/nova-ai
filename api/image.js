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

    const attempts = [
      {
        url: "https://router.huggingface.co/nebius/v1/images/generations",
        payload: { model: "black-forest-labs/flux-schnell", prompt, n: 1, size: "1024x1024" },
      },
      {
        url: "https://router.huggingface.co/together/v1/images/generations",
        payload: { model: "black-forest-labs/FLUX.1-schnell", prompt, n: 1, size: "1024x1024" },
      },
      {
        url: "https://router.huggingface.co/hf-inference/models/black-forest-labs/FLUX.1-dev",
        payload: { inputs: prompt },
      },
      {
        url: "https://router.huggingface.co/hf-inference/models/stabilityai/stable-diffusion-3.5-large",
        payload: { inputs: prompt },
      },
    ];

    let lastReason = "";

    for (const item of attempts) {
      try {
        const resp = await fetch(item.url, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${HF_TOKEN}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(item.payload),
        });

        const contentType = resp.headers.get("content-type") || "";
        if (resp.ok && contentType.startsWith("image/")) {
          const bytes = new Uint8Array(await resp.arrayBuffer());
          let bin = "";
          for (let i = 0; i < bytes.length; i++) {
            bin += String.fromCharCode(bytes[i]);
          }
          const b64 = btoa(bin);
          return res.end(JSON.stringify({ imageUrl: `data:${contentType};base64,${b64}` }));
        }

        const text = await resp.text();
        if (resp.ok) {
          try {
            const json = JSON.parse(text);
            const b64 = json?.data?.[0]?.b64_json;
            if (b64) {
              return res.end(JSON.stringify({ imageUrl: `data:image/png;base64,${b64}` }));
            }
            const url = json?.data?.[0]?.url;
            if (url) {
              return res.end(JSON.stringify({ imageUrl: url }));
            }
          } catch (_) {}
        }

        lastReason = `${item.url.split("/")[3]} (${resp.status}): ${text.slice(0, 120)}`;
      } catch (e) {
        lastReason = `${item.url.split("/")[3]}: ${e?.message || "err"}`;
      }
    }

    res.statusCode = 502;
    return res.end(JSON.stringify({ error: lastReason || "تعذر التوليد من جميع المزودات" }));
  } catch (err) {
    res.statusCode = 500;
    return res.end(JSON.stringify({ error: err?.message || "خطأ داخلي في السيرفر" }));
  }
}
