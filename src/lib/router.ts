import data from '../data.json';
export type Spec=(typeof data.s)[number];export type Tool=(typeof data.t)[number];
const score=(q:string,k:string)=>k.split(',').filter(w=>q.includes(w.toLowerCase())).reduce((n,w)=>n+w.length,0);
/** SMART ROUTER: keyword scoring. Augment with an LLM classifier via /api/ai later. */
export function route(q:string){const s=q.toLowerCase();
const spec=[...data.s].map(x=>({x,n:score(s,x.k)})).sort((a,b)=>b.n-a.n)[0];
const tool=[...data.t].map(x=>({x,n:score(s,x.k)})).sort((a,b)=>b.n-a.n)[0];
return{spec:spec.n?spec.x:null,tool:tool.n?tool.x:data.t[0]}}
export async function askAI(prompt:string,system=''):Promise<string>{
const r=await fetch('/api/ai',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prompt,system})});
if(!r.ok)throw new Error((await r.json().catch(()=>({}))).error||'AI backend unavailable');return (await r.json()).text}