import {useState} from 'react';import {route,askAI} from './lib/router';
export default function App(){const[q,setQ]=useState('');const[out,setOut]=useState('');const[err,setErr]=useState('');const[busy,setBusy]=useState(false);
const r=q?route(q):null;
const run=async()=>{setBusy(true);setErr('');setOut('');try{setOut(await askAI(q))}catch(e){setErr((e as Error).message)}setBusy(false)};
return<main className="min-h-screen bg-nova-bg p-6 grid place-items-center"><div className="w-full max-w-xl space-y-3">
<h1 className="text-3xl font-bold text-nova">NOVA AI</h1><p>Your AI, All in One Place.</p>
<textarea className="w-full rounded-xl border p-3" value={q} onChange={e=>setQ(e.target.value)} placeholder="اكتب طلبك…"/>
{r&&<p className="text-sm">{r.spec?.ar??'عام'} → {r.tool.ar}</p>}
<button disabled={!q||busy} onClick={run} className="rounded-xl bg-nova text-white px-4 py-2">{busy?'…':'إرسال'}</button>
{err&&<p className="text-red-600 text-sm">{err}</p>}{out&&<pre className="whitespace-pre-wrap">{out}</pre>}</div></main>}