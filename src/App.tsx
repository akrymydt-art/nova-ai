import { useState } from 'react';
import { route, askAI } from './lib/router';

type Msg = {
  id: number;
  role: 'user' | 'assistant';
  text: string;
  routed?: string;
};

export default function App() {
  const [q, setQ] = useState('');
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const liveRoute = q.trim() ? route(q.trim()) : null;

  const run = async () => {
    const promptText = q.trim();
    if (!promptText || busy) return;

    const currentRoute = route(promptText);
    const routedLabel = `${currentRoute.spec?.ar ?? 'عام'} → ${currentRoute.tool.ar}`;

    setQ('');
    setErr('');
    setBusy(true);

    const userMsg: Msg = {
      id: Date.now(),
      role: 'user',
      text: promptText,
      routed: routedLabel,
    };
    setMsgs((prev) => [...prev, userMsg]);

    try {
      const reply = await askAI(promptText);
      setMsgs((prev) => [
        ...prev,
        {
          id: Date.now() + 1,
          role: 'assistant',
          text: reply,
        },
      ]);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="min-h-screen bg-nova-bg p-6 grid place-items-center" dir="rtl">
      <div className="w-full max-w-xl space-y-4">
        <div className="flex items-center gap-3">
          <img
            src="/icon-192.png"
            alt="NOVA AI"
            className="w-11 h-11 rounded-2xl object-cover"
          />
          <div>
            <h1 className="text-3xl font-bold text-nova">NOVA AI</h1>
            <p>Your AI, All in One Place.</p>
          </div>
        </div>

        <div className="space-y-2">
          <textarea
            className="w-full rounded-xl border p-3"
            rows={3}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                run();
              }
            }}
            placeholder="اكتب طلبك… (Enter للإرسال، Shift+Enter لسطر جديد)"
          />

          {liveRoute && (
            <p className="text-sm">
              {liveRoute.spec?.ar ?? 'عام'} → {liveRoute.tool.ar}
            </p>
          )}

          <button
            disabled={!q.trim() || busy}
            onClick={run}
            className="rounded-xl bg-nova text-white px-4 py-2 disabled:opacity-50"
          >
            {busy ? '…' : 'إرسال'}
          </button>
        </div>

        {err && <p className="text-red-600 text-sm">{err}</p>}

        {msgs.length > 0 && (
          <div className="space-y-3 rounded-xl border p-4 max-h-[60vh] overflow-y-auto">
            {msgs.map((m) => (
              <div
                key={m.id}
                className={
                  m.role === 'user'
                    ? 'rounded-lg border p-3 font-medium'
                    : 'rounded-lg border p-3 whitespace-pre-wrap'
                }
              >
                {m.routed && <div className="text-xs opacity-70 mb-1">{m.routed}</div>}
                <div>{m.text}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
