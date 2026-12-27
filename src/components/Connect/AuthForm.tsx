import React, { useEffect, useState } from 'react';
import { Account, api } from './api';

type Mode = 'login' | 'register' | 'reset';
const TEXT: Record<Mode, { title: string; button: string }> = {
  login: { title: 'Log in with your email', button: 'Log in' },
  register: { title: 'Create your account', button: 'Create account' },
  reset: { title: 'Choose a new password', button: 'Save and log in' }
};

export const AuthForm: React.FC<{ onDone: (a: Account) => void }> = ({ onDone }) => {
  const [mode, setMode] = useState<Mode>('login');
  const [role, setRole] = useState<'student' | 'teacher'>('student');
  const [form, setForm] = useState({ email: '', password: '', name: '', teacherCode: '', code: '' });
  const [codeSent, setCodeSent] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [anyEmail, setAnyEmail] = useState(false);
  useEffect(() => { api<{ anyEmail: boolean }>('health').then(h => setAnyEmail(h.anyEmail), () => { /* keep the college-only rule */ }); }, []);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });
  const isNew = mode === 'register';
  const email = form.email.trim();

  const run = async (work: () => Promise<void>) => {
    setBusy(true); setError(''); setNote('');
    try { await work(); } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };
  const sendCode = () => run(async () => {
    await api('code', 'POST', { email });
    setCodeSent(true);
    setNote(`We sent a 6-digit code to ${email}. It works for 10 minutes. Check spam if you do not see it.`);
  });
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode !== 'login' && !codeSent) sendCode();
    else run(async () => onDone(await api<Account>(mode, 'POST', { ...form, email, role })));
  };
  const go = (next: Mode) => { setMode(next); setCodeSent(false); setForm({ ...form, code: '', password: '' }); setError(''); setNote(''); };

  return (
    <div className="h-full overflow-y-auto px-4 py-8">
      <form onSubmit={submit} className="mx-auto grid max-w-sm gap-4">
        <div>
          <h2 className="text-2xl font-bold">{TEXT[mode].title}</h2>
          <p className="mt-1 text-muted">{mode === 'reset' ? 'We will email you a code to make sure it is you.' : 'Message your teachers and students, get notices, and find where a teacher sits.'}</p>
        </div>
        {/* Details stay fixed once a code is on its way to that address. */}
        <fieldset disabled={codeSent} className="grid min-w-0 gap-4 disabled:opacity-60">
          {isNew && (
            <>
              <div role="group" aria-label="I am a" className="grid grid-cols-2 gap-2">
                {(['student', 'teacher'] as const).map(r => <button key={r} type="button" className="chip justify-center" aria-pressed={role === r} onClick={() => setRole(r)}>{r === 'student' ? 'Student' : 'Teacher'}</button>)}
              </div>
              <label><span className="label">Full name</span><input className="field" required maxLength={60} autoComplete="name" value={form.name} onChange={set('name')} /></label>
            </>
          )}
          <label><span className="label">{anyEmail ? 'Email' : 'College email'}</span>
            <input className="field" type="email" required maxLength={80} autoComplete="username" placeholder="you@gniot.net.in" pattern={anyEmail ? undefined : '\\s*[^@\\s]+@[gG][nN][iI][oO][tT]\\.[nN][eE][tT]\\.[iI][nN]\\s*'} title={anyEmail ? undefined : 'Use your college email, ending in @gniot.net.in'} value={form.email} onChange={set('email')} />
            {anyEmail && isNew && <span className="mt-1 block text-sm text-muted">Use your @gniot.net.in email if you have one.</span>}</label>
        </fieldset>
        <label><span className="label">{mode === 'reset' ? 'New password' : 'Password'}</span>
          <input className="field" type="password" required minLength={mode === 'login' ? undefined : 8} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={form.password} onChange={set('password')} />
          {mode !== 'login' && <span className="mt-1 block text-sm text-muted">At least 8 characters. Do not reuse your email password.</span>}</label>
        {isNew && role === 'teacher' && (
          <label><span className="label">Staff code</span><input className="field" required autoComplete="off" value={form.teacherCode} onChange={set('teacherCode')} />
            <span className="mt-1 block text-sm text-muted">The college office gives this to teachers.</span></label>
        )}
        {note && <p role="status" className="text-good">{note}</p>}
        {codeSent && <label><span className="label">Code from the email</span>
          <input className="field text-lg tracking-widest" autoFocus required inputMode="numeric" autoComplete="one-time-code" pattern="\s*[0-9]{3}\s*[0-9]{3}\s*" title="6 digits" value={form.code} onChange={set('code')} /></label>}
        {error && <p role="alert" className="font-medium text-bad">{error}</p>}
        <button className="btn" disabled={busy}>{busy ? 'Please wait…' : mode !== 'login' && !codeSent ? 'Email me a code' : TEXT[mode].button}</button>
        {codeSent && (
          <div className="flex flex-wrap justify-between gap-x-4 text-sm font-semibold text-brand">
            <button type="button" className="min-h-10" disabled={busy} onClick={sendCode}>Send a new code</button>
            <button type="button" className="min-h-10" onClick={() => { setCodeSent(false); setNote(''); setError(''); setForm({ ...form, code: '' }); }}>Change my details</button>
          </div>
        )}
        <div className="grid gap-2">
          <button type="button" className="btn-quiet" onClick={() => go(mode === 'login' ? 'register' : 'login')}>{mode === 'login' ? 'Create a new account' : 'Back to log in'}</button>
          {mode === 'login' && <button type="button" className="min-h-10 text-sm font-semibold text-brand" onClick={() => go('reset')}>Forgot password</button>}
        </div>
      </form>
    </div>
  );
};
