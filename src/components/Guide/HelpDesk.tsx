import React, { useState } from 'react';
import { Account, api, Ticket, TOPICS, when } from '../Connect/api';

export const HelpDesk: React.FC<{ me: Account; tickets: Ticket[]; onChanged: () => void }> = ({ me, tickets, onChanged }) => (
  <section className="grid gap-3">
    {me.role === 'student' && <Ask onChanged={onChanged} />}
    {tickets.map(t => (
      <article key={t.id} className="rounded-2xl bg-surface p-4">
        <p className="flex justify-between gap-3 text-sm text-muted"><span><strong className="text-ink">{t.topic}</strong>{!t.mine && ` from ${t.fromName}`}</span><span>{when(t.created)}</span></p>
        <p className="mt-1 whitespace-pre-wrap break-words">{t.question}</p>
        {t.answer ? <div className="mt-3 rounded-xl bg-sunken p-3"><p className="text-sm text-muted">Answered by {t.answeredBy}</p><p className="whitespace-pre-wrap break-words">{t.answer}</p></div>
          : me.role === 'teacher' ? <Write label="Your answer" button="Send answer" max={2000} send={answer => api(`help/${t.id}/answer`, 'POST', { answer })} onChanged={onChanged} />
          : <p className="mt-2 text-sm font-semibold text-muted">Waiting for an answer</p>}
      </article>
    ))}
    {me.role === 'teacher' && !tickets.length && <p className="rounded-2xl bg-surface p-4 text-muted">No questions from students yet.</p>}
  </section>
);

const Ask: React.FC<{ onChanged: () => void }> = ({ onChanged }) => {
  const [topic, setTopic] = useState(TOPICS[0]);
  return (
    <div className="rounded-2xl bg-surface p-4">
      <h2 className="mb-1 font-bold">Ask the help desk</h2>
      <p className="mb-3 text-sm text-muted">Every teacher can see your question and name. Other students cannot.</p>
      <div role="group" aria-label="Topic" className="flex flex-wrap gap-2">{TOPICS.map(t => <button key={t} type="button" className="chip" aria-pressed={topic === t} onClick={() => setTopic(t)}>{t}</button>)}</div>
      <Write label="Your question" button="Send question" max={1000} send={question => api('help', 'POST', { topic, question })} onChanged={onChanged} />
    </div>
  );
};

const Write: React.FC<{ label: string; button: string; max: number; send: (text: string) => Promise<unknown>; onChanged: () => void }> = ({ label, button, max, send, onChanged }) => {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError('');
    try { await send(text); setText(''); onChanged(); } catch (err) { setError((err as Error).message); }
    setBusy(false);
  };
  return (
    <form onSubmit={submit} className="mt-3 grid gap-2">
      <textarea className="field py-2.5" rows={2} required maxLength={max} aria-label={label} placeholder={label} value={text} onChange={e => setText(e.target.value)} />
      {error && <p role="alert" className="text-bad">{error}</p>}
      <button className="btn justify-self-start" disabled={busy || !text.trim()}>{button}</button>
    </form>
  );
};
