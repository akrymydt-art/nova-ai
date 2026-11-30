export default async function handler(req, res) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");

  if (req.method !== "POST") {
    res.statusCode = 405;
    return res.end(JSON.stringify({ error: "Method not allowed" }));
  }

  const HF_TOKEN = process.env.HF_TOKEN;
  if (!HF_TOKEN) {
    res.statusCode = 503;
    return res.end(
      JSON.stringify({
        error: "أضف متغير البيئة المجاني HF_TOKEN في إعدادات Vercel أولاً.",
      })
    );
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

    const rawPrompt = String(body.prompt || "").trim();
    if (!rawPrompt) {
      res.statusCode = 400;
      return res.end(JSON.stringify({ error: "يرجى كتابة وصف للصورة أولاً." }));
    }

    const isLogo = /شعار|logo|icon/i.test(rawPrompt);
    const finalPrompt = isLogo
      ? `Clean modern minimalist vector app logo design, geometric icon, sharp edges, no human face, no portrait, solid clean background. Prompt: ${rawPrompt}`
      : rawPrompt;

    const models = [
      "black-forest-labs/FLUX.1-schnell",
      "stabilityai/stable-diffusion-xl-base-1.0",
    ];

    let lastErr = "تعذر توليد الصورة حالياً، جرّب مرة أخرى بعد قليل.";

    for (const model of models) {
      try {
        const resp = await fetch(
          `https://router.huggingface.co/hf-inference/models/${model}`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${HF_TOKEN}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ inputs: finalPrompt }),
          }
        );

        const contentType = resp.headers.get("content-type") || "";
        if (resp.ok && contentType.startsWith("image/")) {
          const arrBuf = await resp.arrayBuffer();
          const b64 = Buffer.from(arrBuf).toString("base64");
          return res.end(JSON.stringify({ imageUrl: `data:${contentType};base64,${b64}` }));
        }

        const errText = await resp.text();
        try {
          const errJson = JSON.parse(errText);
          if (errJson.error) lastErr = errJson.error;
        } catch (_) {
          if (errText) lastErr = errText.slice(0, 200);
        }
      } catch (e) {
        lastErr = e?.message || lastErr;
      }
    }

    res.statusCode = 502;
    return res.end(JSON.stringify({ error: lastErr }));
  } catch (err) {
    res.statusCode = 500;
    return res.end(JSON.stringify({ error: err?.message || "Server error" }));
  }
}
