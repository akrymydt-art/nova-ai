# NOVA AI - تشغيل على Windows
1. ثبّت Node.js LTS من nodejs.org
2. افتح PowerShell داخل المجلد: `npm install` ثم `npm run dev` وافتح http://localhost:5173
3. لتفعيل الذكاء الاصطناعي: خذ مفتاح Gemini مجاني من Google AI Studio، وفي نافذة ثانية:
   `$env:GEMINI_API_KEY="مفتاحك"; npm run server`
المفتاح يبقى في الخادم فقط. بدون مفتاح تظهر رسالة واضحة بدل نتيجة مزيفة.
الهيكل: src/data.json (التخصصات والأدوات) - src/lib/router.ts (SMART ROUTER) - server/index.mjs (وكيل آمن)
