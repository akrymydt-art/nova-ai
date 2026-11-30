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

    const isLogo = /شعار|logo|icon|براند|brand/i.test(rawPrompt);
    const finalPrompt = isLogo
      ? `${rawPrompt}, modern minimalist vector logo mark, crisp edges, clean studio background, high resolution, no watermark, no text clutter`
      : `${rawPrompt}, ultra detailed high resolution, sharp focus, realistic lighting, clean composition, no watermark, no signature`;

    const seed = Math.floor(Math.random() * 1000000);
    const pollinationsUrl =
      `https://image.pollinations.ai/prompt/${encodeURIComponent(finalPrompt)}` +
      `?width=1024&height=1024&seed=${seed}&nologo=true&enhance=true`;

    const resp = await fetch(pollinationsUrl);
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
        error: errText.slice(0, 200) || "تعذر توليد الصورة حالياً، جرّب مرة ثانية",
      })
    );
  } catch (err) {
    res.statusCode = 500;
    return res.end(JSON.stringify({ error: err?.message || "خطأ داخلي في السيرفر" }));
  }
}
