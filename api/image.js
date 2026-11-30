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

    // تنظيف العبارات العربية الزائدة قبل الترجمة
    const cleanArabic = rawPrompt.replace(/^(بدي|أريد|اريد|صورة|صورة\s+لـ|رسم|رسمة|اعطني)\s+(صورة\s+)?/i, "").trim();

    let englishPrompt = cleanArabic;
    if (/[\u0600-\u06FF]/.test(cleanArabic)) {
      try {
        const trResp = await fetch(
          `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=en&dt=t&q=${encodeURIComponent(cleanArabic)}`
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

    // تحديد نوع الطلب لتوجيه النموذج
    const combinedText = `${cleanArabic} ${englishPrompt}`.toLowerCase();
    const isLogo = /\b(logo|icon|شعار|براند|brand|emblem)\b/i.test(combinedText);
    const isBuilding = /\b(building|house|home|villa|construction|بناء|منزل|بيت|فيلا|عمارة|دار)\b/i.test(combinedText);
    const isArt = /\b(painting|drawing|sketch|art|illustration|لوحة|رسمة)\b/i.test(combinedText);

    let typePrefix = "";
    if (isLogo) {
      typePrefix = "Professional modern vector logo design for ";
    } else if (isBuilding) {
      typePrefix = "Photorealistic architectural photograph of ";
    } else if (isArt) {
      typePrefix = "High quality digital art of ";
    } else {
      typePrefix = "Detailed sharp photograph of ";
    }

    const negativePrompt = ", (text, signature, watermark, blurry, deformed faces, cartoonish, bad anatomy, low quality, extra fingers, missing limbs, distorted objects:1.5)";
    const finalPrompt = typePrefix + englishPrompt + negativePrompt;

    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

    // وضع مصادر متعددة مع تضمين seed عشوائي لتجنب الكاش
    const candidates = [
      () => {
        const seed = Math.floor(Math.random() * 1000000000); // رقم عشوائي طويل جداً
        return `https://image.pollinations.ai/prompt/${encodeURIComponent(finalPrompt)}?model=flux&width=1024&height=1024&seed=${seed}&nologo=true&nofeed=true`;
      },
      () => {
        const seed = Math.floor(Math.random() * 1000000000);
        return `https://pollinations.ai/p/${encodeURIComponent(finalPrompt)}?width=1024&height=1024&seed=${seed}&nologo=true&nofeed=true`;
      },
      () => {
        const seed = Math.floor(Math.random() * 1000000000);
        return `https://image.pollinations.ai/prompt/${encodeURIComponent(finalPrompt)}?model=turbo&width=1024&height=1024&seed=${seed}&nologo=true&nofeed=true`;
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

          // محاولة قص الشريط السفلي (إن توفرت Sharp)
          try {
            const sharpMod = await import("sharp");
            const sharp = sharpMod.default || sharpMod;
            const meta = await sharp(imgBuffer).metadata();
            if (meta?.width && meta?.height && meta.height > 120) {
              const cropHeight = Math.round(meta.height * 0.92);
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
          await sleep(1200); // انتظار أطول عند الضغط
        }
      } catch (_) {
        await sleep(800);
      }
    }

    res.statusCode = 503;
    return res.end(
      JSON.stringify({
        error: "المزود المجاني مضغوط جداً حالياً، جرب مرة ثانية بعد قليل",
      })
    );
  } catch (err) {
    res.statusCode = 500;
    return res.end(JSON.stringify({ error: err?.message || "خطأ داخلي في السيرفر" }));
  }
}
