import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { LocationItem } from '../../types/navigator';
import { currentPush } from '../../utils/push';
import { Account, api, ApiError, describe, forgetSaved, Notice, Person, StudentProfile, teaches, TeacherProfile, when } from './api';
import { AuthForm } from './AuthForm';
import { SetupChat } from './SetupChat';
import { Chat } from './Chat';
import { Notices } from './Notices';

interface Props { locations: LocationItem[]; visible: boolean; onUnread: (n: number) => void; onLocate: (placeId: string, room?: string) => void;
  onSession: (me: Account | null, people: Person[]) => void; onGuideChange: () => void; openChat: { id: number; at: number } | null }

export const ConnectTab: React.FC<Props> = ({ locations, visible, onUnread, onLocate, onSession, onGuideChange, openChat }) => {
  const [me, setMe] = useState<Account | null | undefined>(undefined);
  const [error, setError] = useState('');
  const [people, setPeople] = useState<Person[]>([]);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [view, setView] = useState<'messages' | 'notices'>('messages');
  const [chat, setChat] = useState<{ id: number; startWith: string } | null>(null);
  const [tick, setTick] = useState(0);
  const [query, setQuery] = useState('');
  const [mineOnly, setMineOnly] = useState(true);
  const [editing, setEditing] = useState(false);

  const failed = (e: unknown) => { if ((e as ApiError).status === 401) setMe(null); else setError((e as Error).message); };
  const loadMe = useCallback(() => { setError(''); api<Account | null>('me').then(setMe, failed); }, []);
  const loadPeople = useCallback(() => api<Person[]>('people').then(p => { setPeople(p); setError(''); }, failed), []);
  const loadNotices = useCallback(() => api<Notice[]>('notices').then(setNotices, failed), []);
  useEffect(loadMe, [loadMe]);

  useEffect(() => { onSession(me?.profile ? me : null, people); }, [me, people]);
  useEffect(() => { if (openChat) { setView('messages'); setChat({ id: openChat.id, startWith: '' }); } }, [openChat]);

  const ready = !!me?.profile;
  useEffect(() => {
    if (!ready) return;
    const refresh = () => { loadPeople(); loadNotices(); setTick(t => t + 1); onGuideChange(); };
    const events = new EventSource('/api/events');
    events.onopen = refresh; // also catches up after a dropped connection
    events.onmessage = e => {
      const { type } = JSON.parse(e.data);
      if (type === 'message') { loadPeople(); setTick(t => t + 1); }
      if (type === 'notice') loadNotices();
      if (type === 'calendar' || type === 'help') onGuideChange();
      if (type === 'people') { loadPeople(); loadNotices(); }
    };
    loadPeople(); loadNotices(); // offline, these come from the saved copy
    return () => events.close();
  }, [ready, me?.id]);

  const unreadMessages = people.reduce((n, p) => n + p.unread, 0);
  const newNotices = me?.role === 'student' ? notices.filter(n => !n.done).length : 0;
  useEffect(() => { onUnread(ready ? unreadMessages + newNotices : 0); }, [ready, unreadMessages, newNotices]);

  const isMine = useCallback((p: Person) => {
    if (!me?.profile || p.role === me.role) return false;
    return me.role === 'teacher' ? teaches(me.profile as TeacherProfile, p.profile as StudentProfile) : teaches(p.profile as TeacherProfile, me.profile as StudentProfile);
  }, [me]);

  const shown = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return people
      .filter(p => words.length ? words.every(w => `${p.name} ${p.email ?? ''} ${describe(p)}`.toLowerCase().includes(w)) : !mineOnly || isMine(p) || p.last)
      .sort((a, b) => (b.last?.created ?? 0) - (a.last?.created ?? 0) || a.name.localeCompare(b.name));
  }, [people, query, mineOnly, isMine]);

  if (me === undefined) return error
    ? <div className="grid h-full place-content-center gap-4 p-6 text-center"><p>{error}</p><button className="btn justify-self-center" onClick={loadMe}>Try again</button></div>
    : <p className="p-8 text-center text-muted">Loading…</p>;
  if (me === null) return <AuthForm onDone={setMe} />;
  if (!me.profile || editing) return <SetupChat me={me} locations={locations} onDone={a => { setMe(a); setEditing(false); loadPeople(); loadNotices(); }} onCancel={editing ? () => setEditing(false) : undefined} />;

  const logout = async () => { try {
    const push = await currentPush().catch(() => null);
    await api('logout', 'POST', { address: push?.endpoint });
    push?.unsubscribe().catch(() => {});
    forgetSaved(); setMe(null); setPeople([]); setNotices([]); setChat(null); setView('messages');
  } catch (e) { failed(e); } };
  const person = people.find(p => p.id === chat?.id);
  const others = me.role === 'teacher' ? 'students' : 'teachers';
  const tabs = [{ id: 'messages' as const, label: 'Messages', count: unreadMessages }, { id: 'notices' as const, label: 'Notices', count: newNotices }];

  return (
    <div className="flex h-full flex-col">
      <div className={`flex-wrap items-center gap-x-4 border-b border-line bg-surface px-4 ${view === 'messages' && person ? 'hidden md:flex' : 'flex'}`}>
        {tabs.map(t => (
          <button key={t.id} onClick={() => setView(t.id)} aria-current={view === t.id ? 'page' : undefined}
            className={`min-h-12 border-b-2 font-semibold ${view === t.id ? 'border-brand text-brand' : 'border-transparent text-muted'}`}>{t.label}{t.count > 0 && ` (${t.count})`}</button>
        ))}
        <details className="relative ml-auto">
          <summary className="flex min-h-12 max-w-40 list-none items-center truncate font-semibold">My account</summary>
          <div className="absolute right-0 top-full z-20 grid w-64 gap-2 rounded-2xl bg-surface p-4 shadow-xl">
            <p className="font-bold">{me.name}</p>
            <p className="text-sm text-muted">{me.email}<br />{describe({ role: me.role, profile: me.profile } as Person)}</p>
            <button className="btn-quiet" onClick={() => setEditing(true)}>Change my details</button>
            <button className="btn-quiet" onClick={logout}>Log out</button>
          </div>
        </details>
      </div>
      {error && <p role="alert" className="bg-surface px-4 py-2 text-bad">{error}</p>}
      <div className="min-h-0 flex-1">
        {view === 'notices' ? (
          <Notices me={me} people={people} notices={notices} locations={locations} onLocate={onLocate} onChanged={loadNotices}
            onReply={(id, quote) => { setChat({ id, startWith: `About “${quote.length > 80 ? `${quote.slice(0, 80)}…` : quote}”: ` }); setView('messages'); }} />
        ) : (
          <div className="flex h-full">
            <section aria-label="People" className={`w-full flex-col border-line bg-surface md:flex md:w-88 md:border-r ${person ? 'hidden' : 'flex'}`}>
              <div className="grid gap-2 p-3">
                <div className="relative"><Search className="absolute left-3 top-3 size-5 text-muted" aria-hidden />
                  <input className="field pl-10" aria-label={`Search ${others}`} placeholder={me.role === 'teacher' ? 'Name, email, course or year' : 'Name or subject'} value={query} onChange={e => setQuery(e.target.value)} /></div>
                <div className="flex gap-2">
                  <button className="chip" aria-pressed={mineOnly} onClick={() => setMineOnly(true)}>My {others}</button>
                  <button className="chip" aria-pressed={!mineOnly} onClick={() => setMineOnly(false)}>Everyone</button>
                </div>
              </div>
              <ul className="min-h-0 flex-1 overflow-y-auto border-t border-line">
                {shown.map(p => (
                  <li key={p.id} className="border-b border-line">
                    <button onClick={() => setChat({ id: p.id, startWith: '' })} aria-current={p.id === person?.id ? 'true' : undefined} className={`flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-sunken ${p.id === person?.id ? 'bg-brand-soft' : ''}`}>
                      <span className="min-w-0 flex-1">
                        <span className="flex justify-between gap-2"><span className="truncate font-semibold">{p.name}</span>{p.last && <span className="shrink-0 text-xs text-muted">{when(p.last.created)}</span>}</span>
                        <span className="block truncate text-sm text-muted">{describe(p)}</span>
                        {p.last && <span className={`block truncate text-sm ${p.unread ? 'font-bold' : 'text-muted'}`}>{p.last.body}</span>}
                      </span>
                      {p.unread > 0 && <span className="min-w-6 rounded-full bg-brand px-1.5 text-center text-sm font-bold text-on-brand">{p.unread}</span>}
                    </button>
                  </li>
                ))}
                {!shown.length && <li className="px-4 py-10 text-center text-muted">{query ? 'Nobody matches that search.' : mineOnly ? `None of your ${others} have joined yet.` : 'Nobody else has joined yet.'}</li>}
              </ul>
            </section>
            <section aria-label="Conversation" className={`min-w-0 flex-1 md:block ${person ? 'block' : 'hidden'}`}>
              {person ? <Chat key={`${person.id}:${chat!.startWith}`} person={person} meId={me.id} locations={locations} onLocate={onLocate} onBack={() => setChat(null)} tick={tick} visible={visible} startWith={chat!.startWith} onRead={loadPeople} />
                : <p className="grid h-full place-items-center p-6 text-muted">Choose someone to start a conversation.</p>}
            </section>
          </div>
        )}
      </div>
    </div>
  );
};
