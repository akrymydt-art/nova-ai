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

    const cleanedArabic = rawPrompt
      .replace(/^(بدي|اريد|أريد|اعطني|أعطني|هات)\s+(صورة|رسم|صورة\s+لـ?|رسم\s+لـ?)\s*/i, "")
      .trim() || rawPrompt;

    let englishPrompt = cleanedArabic;
    if (/[\u0600-\u06FF]/.test(cleanedArabic)) {
      try {
        const trResp = await fetch(
          `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=en&dt=t&q=${encodeURIComponent(cleanedArabic)}`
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

    const combinedText = `${rawPrompt} ${englishPrompt}`;
    const isLogo = /\b(logo|icon|brand|emblem)\b|شعار|هوية|براند/i.test(combinedText);
    const isConstruction =
      /\b(under construction|construction|house|building|villa|concrete|rebar|scaffolding|architecture|facade)\b|قيد البناء|بناء|اعمار|إعمار|دار|بيت|فيلا|خرسانة|معماري|واجهة/i.test(
        combinedText
      );

    let finalPrompt = `${englishPrompt}, realistic photography, clear subject, sharp focus, balanced lighting, high detail, no people portrait, no text`;
    if (isLogo) {
      finalPrompt = `Minimalist modern flat vector logo emblem for ${englishPrompt}, clean geometric icon in center, bold shapes, centered composition, solid dark background, crisp edges, professional branding`;
    } else if (isConstruction) {
      finalPrompt = `${englishPrompt}, architectural construction site photography, concrete columns and slabs, steel rebar, scaffolding, raw building materials, natural daylight, wide architectural view, no human portrait, no watermark`;
    }

    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

    const candidates = [
      () => {
        const seed = Math.floor(Math.random() * 1000000);
        return `https://image.pollinations.ai/prompt/${encodeURIComponent(finalPrompt)}?model=flux&width=1024&height=1024&seed=${seed}&nofeed=true`;
      },
      () => {
        const seed = Math.floor(Math.random() * 1000000);
        return `https://pollinations.ai/p/${encodeURIComponent(finalPrompt)}?width=1024&height=1024&seed=${seed}&nologo=true`;
      },
      () => {
        const seed = Math.floor(Math.random() * 1000000);
        return `https://image.pollinations.ai/prompt/${encodeURIComponent(finalPrompt)}?model=turbo&width=768&height=768&seed=${seed}&nofeed=true`;
      },
    ];

    for (let i = 0; i < candidates.length; i++) {
      const url = candidates[i]();
      try {
        const resp = await fetch(url);
        const contentType = resp.headers.get("content-type") || "";

        if (resp.ok && contentType.startsWith("image/")) {
          let imgBuffer = Buffer.from(await resp.arrayBuffer());
          let finalMime = contentType;

          try {
            const sharpMod = await import("sharp");
            const sharp = sharpMod.default || sharpMod;
            const meta = await sharp(imgBuffer).metadata();
            if (meta?.width && meta?.height && meta.height > 120) {
              const cropHeight = Math.round(meta.height * 0.93);
              imgBuffer = await sharp(imgBuffer)
                .extract({ left: 0, top: 0, width: meta.width, height: cropHeight })
                .png()
                .toBuffer();
              finalMime = "image/png";
            }
          } catch (_) {}

          const b64 = imgBuffer.toString("base64");
          return res.end(JSON.stringify({ imageUrl: `data:${finalMime};base64,${b64}` }));
        }

        if (resp.status === 503 || resp.status === 429) {
          await sleep(1200);
        }
      } catch (_) {
        await sleep(800);
      }
    }

    res.statusCode = 503;
    return res.end(
      JSON.stringify({
        error: "المزود المجاني مضغوط حالياً، انتظر 10 ثوانٍ واضغط توليد مرة ثانية",
      })
    );
  } catch (err) {
    res.statusCode = 500;
    return res.end(JSON.stringify({ error: err?.message || "خطأ داخلي في السيرفر" }));
  }
}
