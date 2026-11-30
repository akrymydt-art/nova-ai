export default async function handler(req, res) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");

  if (req.method !== "POST") {
    res.statusCode = 405;
    return res.end(JSON.stringify({ error: "Method not allowed" }));
  }

  const HF_TOKEN = process.env.HF_TOKEN;
  if (!HF_TOKEN) {
    res.statusCode = 503;
    return res.end(JSON.stringify({ error: "أضف HF_TOKEN في Vercel أولاً." }));
  }

  try {
    let body = {};
    if (typeof req.body === "string") {
      try { body = JSON.parse(req.body || "{}"); } catch (_) {}
    } else if (req.body && typeof req.body === "object") {
      body = req.body;
    }

    const rawPrompt = String(body.prompt || "").trim();
    if (!rawPrompt) {
      res.statusCode = 400;
      return res.end(JSON.stringify({ error: "اكتب وصف الصورة أولاً." }));
    }

    const resp = await fetch(
      "https://api-inference.huggingface.co/models/stabilityai/stable-diffusion-xl-base-1.0",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${HF_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ inputs: rawPrompt }),
      }
    );

    const contentType = resp.headers.get("content-type") || "";
    if (resp.ok && contentType.startsWith("image/")) {
      const arrBuf = await resp.arrayBuffer();
      const b64 = Buffer.from(arrBuf).toString("base64");
      return res.end(JSON.stringify({ imageUrl: `data:${contentType};base64,${b64}` }));
    }

    const errText = await resp.text();
    res.statusCode = resp.status || 502;
    return res.end(JSON.stringify({ error: errText.slice(0, 200) || "تعذر التوليد" }));
  } catch (err) {
    res.statusCode = 500;
    return res.end(JSON.stringify({ error: err?.message || "Server error" }));
  }
}
