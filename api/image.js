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
    if (typeof body === "string") {
      body = body ? JSON.parse(body) : {};
    }
    const prompt = String(body?.prompt || "").trim();
    if (!prompt) {
      res.statusCode = 400;
      return res.end(JSON.stringify({ error: "اكتب وصف الصورة أولاً" }));
    }

    const models = [
      "stabilityai/stable-diffusion-xl-base-1.0",
      "runwayml/stable-diffusion-v1-5",
      "prompthero/openjourney",
    ];

    let lastError = "Not Found";

    for (const model of models) {
      const resp = await fetch(
        `https://router.huggingface.co/hf-inference/models/${model}`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${HF_TOKEN}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ inputs: prompt }),
        }
      );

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

      const errText = await resp.text();
      if (resp.status !== 404 && resp.status !== 410) {
        res.statusCode = resp.status || 502;
        return res.end(JSON.stringify({ error: errText.slice(0, 220) || "تعذر التوليد" }));
      }
      lastError = errText.slice(0, 220) || "Not Found";
    }

    res.statusCode = 404;
    return res.end(JSON.stringify({ error: lastError }));
  } catch (err) {
    res.statusCode = 500;
    return res.end(JSON.stringify({ error: err?.message || "خطأ داخلي في السيرفر" }));
  }
}
