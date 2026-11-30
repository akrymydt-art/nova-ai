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

    const rawPrompt = String(body?.prompt || body?.inputs || body?.text || "").trim();
    if (!rawPrompt) {
      res.statusCode = 400;
      return res.end(JSON.stringify({ error: "اكتب وصف الصورة أولاً" }));
    }

    const isLogo = /شعار|logo|icon|براند|brand/i.test(rawPrompt);
    const enhancedPrompt = isLogo
      ? `${rawPrompt}, clean modern vector logo icon, sharp geometric lines, high clarity, studio quality, solid background, no watermark, no signature`
      : `${rawPrompt}, high detail, sharp focus, clear lighting, high resolution photography or render, no watermark, no signature`;

    const attempts = [
      {
        url: "https://router.huggingface.co/hf-inference/models/stabilityai/stable-diffusion-xl-base-1.0",
        payload: { inputs: enhancedPrompt },
      },
      {
        url: "https://router.huggingface.co/hf-inference/models/black-forest-labs/FLUX.1-schnell",
        payload: { inputs: enhancedPrompt },
      },
      {
        url: "https://router.huggingface.co/hf-inference/models/runwayml/stable-diffusion-v1-5",
        payload: { inputs: enhancedPrompt },
      },
    ];

    const reasons = [];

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
            const imgUrl =
              json?.images?.[0]?.url ||
              json?.data?.[0]?.url ||
              (json?.images?.[0]?.b64_json
                ? `data:image/png;base64,${json.images[0].b64_json}`
                : null) ||
              (json?.data?.[0]?.b64_json
                ? `data:image/png;base64,${json.data[0].b64_json}`
                : null);

            if (imgUrl) {
              return res.end(JSON.stringify({ imageUrl: imgUrl }));
            }
          } catch (_) {}
        }

        const provider = item.url.split("/")[3] || "hf";
        reasons.push(`${provider} (${resp.status}): ${text.slice(0, 90)}`);
      } catch (e) {
        const provider = item.url.split("/")[3] || "hf";
        reasons.push(`${provider}: ${e?.message || "error"}`);
      }
    }

    res.statusCode = 502;
    return res.end(JSON.stringify({ error: reasons.join(" | ").slice(0, 320) }));
  } catch (err) {
    res.statusCode = 500;
    return res.end(JSON.stringify({ error: err?.message || "خطأ داخلي في السيرفر" }));
  }
}
