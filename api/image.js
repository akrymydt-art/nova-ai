export default async function handler(req, res) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");

  if (req.method !== "POST") {
    res.statusCode = 405;
    return res.end(JSON.stringify({ error: "Method not allowed" }));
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

    // ترجمة سريعة إذا كان الوصف يحتوي أحرف عربية لتحسين الفهم عند الموديل
    let englishPrompt = rawPrompt;
    if (/[\u0600-\u06FF]/.test(rawPrompt)) {
      try {
        const trResp = await fetch(
          `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=en&dt=t&q=${encodeURIComponent(rawPrompt)}`
        );
        if (trResp.ok) {
          const trData = await trResp.json();
          const translated = Array.isArray(trData?.[0])
            ? trData[0].map((part) => part?.[0] || "").join(" ").trim()
            : "";
          if (translated) {
            englishPrompt = translated;
          }
        }
      } catch (_) {}
    }

    const isLogo = /logo|شعار|icon|brand|براند/i.test(`${rawPrompt} ${englishPrompt}`);
    const finalPrompt = isLogo
      ? `Minimalist modern flat vector logo emblem for ${englishPrompt}, clean geometric star or spark icon in center, bold shapes, centered composition, solid dark or clean light background, sharp edges, professional branding`
      : `${englishPrompt}, clear subject, sharp focus, well lit, realistic and clean composition, high detail`;

    const seed = Math.floor(Math.random() * 1000000);
    const url =
      `https://image.pollinations.ai/prompt/${encodeURIComponent(finalPrompt)}` +
      `?model=flux&width=1024&height=1024&seed=${seed}&nofeed=true`;

    const resp = await fetch(url);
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
    res.statusCode = 502;
    return res.end(
      JSON.stringify({
        error: errText.slice(0, 200) || "تعذر توليد الصورة، جرّب مرة ثانية",
      })
    );
  } catch (err) {
    res.statusCode = 500;
    return res.end(JSON.stringify({ error: err?.message || "خطأ داخلي في السيرفر" }));
  }
}
