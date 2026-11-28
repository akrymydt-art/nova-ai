// Secure AI proxy: key lives ONLY in env, never in the frontend.
import http from 'node:http';
const KEY=process.env.GEMINI_API_KEY,MODEL=process.env.GEMINI_MODEL||'gemini-2.0-flash';
http.createServer(async(req,res)=>{res.setHeader('Content-Type','application/json');
if(req.method!=='POST'||req.url!=='/api/ai'){res.statusCode=404;return res.end('{}')}
if(!KEY){res.statusCode=503;return res.end(JSON.stringify({error:'GEMINI_API_KEY is not set (see README)'}))}
let b='';for await(const c of req)b+=c;const{prompt,system}=JSON.parse(b||'{}');
const r=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${KEY}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({systemInstruction:{parts:[{text:system||''}]},contents:[{parts:[{text:prompt}]}]})});
const j=await r.json();if(!r.ok){res.statusCode=502;return res.end(JSON.stringify({error:j.error?.message||'upstream error'}))}
res.end(JSON.stringify({text:j.candidates?.[0]?.content?.parts?.map(p=>p.text).join('')||''}))}).listen(8787,()=>console.log('AI proxy on :8787'));