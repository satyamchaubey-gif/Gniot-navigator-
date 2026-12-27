import React, { useCallback, useEffect, useState } from 'react';
import { ExternalLink, MessageSquare, Navigation, Phone, Search } from 'lucide-react';
import { LocationItem } from '../../types/navigator';
import { Contact, CHECKED_ON, GRIEVANCE, HOSTEL, OFFICES, SOURCES, URGENT } from '../../data/campusInfo';
import { Account, api, CampusEvent, describe, Person, TeacherProfile, Ticket } from '../Connect/api';
import { Events } from './Events';
import { HelpDesk } from './HelpDesk';

interface Props {
  locations: LocationItem[]; me: Account | null; people: Person[]; tick: number;
  onLocate: (placeId: string, room?: string) => void; onMessage: (id: number) => void; onLogin: () => void;
}
const VIEWS = [['events', 'Events'], ['help', 'Help desk'], ['faculty', 'Faculty'], ['hostel', 'Hostel']] as const;

export const GuideTab: React.FC<Props> = ({ locations, me, people, tick, onLocate, onMessage, onLogin }) => {
  const [view, setView] = useState<(typeof VIEWS)[number][0]>('events');
  const [events, setEvents] = useState<CampusEvent[]>([]);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [error, setError] = useState('');
  const id = me?.id;
  const load = useCallback(async () => {
    if (!id) { setEvents([]); setTickets([]); return; }
    try {
      const [e, t] = await Promise.all([api<CampusEvent[]>('calendar'), api<Ticket[]>('help')]);
      setEvents(e); setTickets(t); setError('');
    } catch (e) { setError((e as Error).message); }
  }, [id]);
  useEffect(() => { load(); }, [load, tick]);

  const login = (why: string) => <div className="grid justify-items-start gap-3 rounded-2xl bg-surface p-4"><p>{why}</p><button className="btn" onClick={onLogin}>Log in or sign up</button></div>;
  return (
    <div className="flex h-full flex-col">
      <div className="flex gap-5 overflow-x-auto border-b border-line bg-surface px-4">
        {VIEWS.map(([key, label]) => (
          <button key={key} onClick={() => setView(key)} aria-current={view === key ? 'page' : undefined}
            className={`min-h-12 shrink-0 border-b-2 font-semibold ${view === key ? 'border-brand text-brand' : 'border-transparent text-muted'}`}>{label}</button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto grid max-w-2xl gap-4 p-4">
          {error && (view === 'events' || view === 'help') && <p role="alert" className="text-bad">{error}</p>}
          {view === 'events' && (me ? <Events me={me} events={events} locations={locations} onLocate={onLocate} onChanged={load} /> : login('Log in to see college events and get reminders.'))}
          {view === 'help' && <>
            {me ? <HelpDesk me={me} tickets={tickets} onChanged={load} /> : login('Log in to ask the help desk a question.')}
            <Contacts title="Urgent" items={URGENT} />
            <Contacts title="College offices" items={OFFICES} />
            <a className="btn-quiet justify-self-start" href={GRIEVANCE} target="_blank" rel="noreferrer">Grievance cell website <ExternalLink className="size-4" aria-hidden /></a>
            <Source url={SOURCES.contact} />
          </>}
          {view === 'faculty' && (me ? <Faculty me={me} people={people} locations={locations} onLocate={onLocate} onMessage={onMessage} /> : login('Log in to see who teaches what and where they sit.'))}
          {view === 'hostel' && <>
            <dl className="divide-y divide-line rounded-2xl bg-surface px-4">
              {HOSTEL.map(h => <div key={h.title} className="py-3 sm:grid sm:grid-cols-[9rem_1fr]"><dt className="font-semibold">{h.title}</dt><dd className="text-muted">{h.text}</dd></div>)}
            </dl>
            {locations.some(l => l.id === 'hostel-complex') && <button className="btn justify-self-start" onClick={() => onLocate('hostel-complex')}><Navigation className="size-4" aria-hidden /> Directions to the hostel</button>}
            <Source url={SOURCES.hostel} />
          </>}
        </div>
      </div>
    </div>
  );
};

const Source: React.FC<{ url: string }> = ({ url }) => (
  <p className="text-sm text-muted">From the <a className="underline" href={url} target="_blank" rel="noreferrer">college website</a>, checked {CHECKED_ON}. Confirm anything important with the office.</p>
);

const Contacts: React.FC<{ title: string; items: Contact[] }> = ({ title, items }) => (
  <section>
    <h2 className="mb-2 font-bold">{title}</h2>
    <ul className="divide-y divide-line rounded-2xl bg-surface">
      {items.map(c => (
        <li key={c.name}><a href={`tel:${c.phone.replace(/[^+\d]/g, '')}`} className="flex min-h-14 items-center gap-3 px-4 py-2">
          <span className="min-w-0 flex-1"><span className="block font-semibold">{c.name}</span>{c.detail && <span className="block text-sm text-muted">{c.detail}</span>}</span>
          <span className="shrink-0 font-semibold text-brand">{c.phone}</span><Phone className="size-4 shrink-0 text-brand" aria-hidden />
        </a></li>
      ))}
    </ul>
  </section>
);

const Faculty: React.FC<{ me: Account } & Pick<Props, 'people' | 'locations' | 'onLocate' | 'onMessage'>> = ({ me, people, locations, onLocate, onMessage }) => {
  const [query, setQuery] = useState('');
  const self = me.role === 'teacher' && me.profile ? [me as unknown as Person] : [];
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const place = (p: Person) => locations.find(l => l.id === (p.profile as TeacherProfile).placeId);
  const teachers = [...self, ...people.filter(p => p.role === 'teacher')];
  const shown = teachers.filter(p => words.every(w => `${p.name} ${describe(p)} ${place(p)?.name ?? ''} ${(p.profile as TeacherProfile).room}`.toLowerCase().includes(w))).sort((a, b) => a.name.localeCompare(b.name));
  return <>
    <div className="relative"><Search className="absolute left-3 top-3 size-5 text-muted" aria-hidden />
      <input className="field pl-10" aria-label="Search faculty" placeholder="Name, subject, year or room" value={query} onChange={e => setQuery(e.target.value)} /></div>
    <ul className="grid gap-3">
      {shown.map(p => {
        const t = p.profile as TeacherProfile;
        return (
          <li key={p.id} className="rounded-2xl bg-surface p-4">
            <p className="font-bold">{p.name}{p.id === me.id && ' (you)'}</p>
            <p className="text-sm text-muted">{describe(p)}</p>
            <p className="mt-1 text-sm">Sits in {[t.room, place(p)?.name].filter(Boolean).join(', ')}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {place(p) && <button className="btn-quiet" onClick={() => onLocate(t.placeId, t.room)}><Navigation className="size-4 text-brand" aria-hidden /> Directions</button>}
              {p.id !== me.id && <button className="btn-quiet" onClick={() => onMessage(p.id)}><MessageSquare className="size-4 text-brand" aria-hidden /> Message</button>}
            </div>
          </li>
        );
      })}
    </ul>
    {!shown.length && <p className="py-8 text-center text-muted">{query ? 'No teacher matches that search.' : 'No teachers have joined yet. They appear here once they sign up.'}</p>}
  </>;
};
