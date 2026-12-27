import React, { useEffect, useState } from 'react';
import { Bell, Plus } from 'lucide-react';
import { LocationItem } from '../../types/navigator';
import { Account, api, CampusEvent, YEARS, yearName, yearsText } from '../Connect/api';
import { PlaceLink, PlaceSelect } from '../Connect/Chat';
import { currentPush, pushSupported, turnOffPush, turnOnPush } from '../../utils/push';

interface Props { me: Account; events: CampusEvent[]; locations: LocationItem[]; onLocate: (id: string) => void; onChanged: () => void }
const showTime = (ms: number) => new Date(ms).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

export const Events: React.FC<Props> = props => {
  const { me, events, locations, onLocate, onChanged } = props;
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState('');
  const remove = async (e: CampusEvent) => {
    if (!confirm(`Remove “${e.title}” for everyone?`)) return;
    try { await api(`calendar/${e.id}/remove`, 'POST'); setError(''); onChanged(); } catch (err) { setError((err as Error).message); }
  };
  return <>
    <PushSwitch />
    {me.role === 'teacher' && (adding ? <AddEvent {...props} onClose={() => setAdding(false)} /> : <button className="btn justify-self-start" onClick={() => setAdding(true)}><Plus className="size-5" aria-hidden /> Add an event</button>)}
    {error && <p role="alert" className="text-bad">{error}</p>}
    {events.map(e => (
      <article key={e.id} className="rounded-2xl bg-surface p-4">
        <p className="text-sm font-semibold text-brand">{showTime(e.starts)}</p>
        <h2 className="text-lg font-bold break-words">{e.title}</h2>
        {e.body && <p className="mt-1 whitespace-pre-wrap break-words">{e.body}</p>}
        <p className="mt-1 text-sm text-muted">{yearsText(e.years)} · Added by {e.mine ? 'you' : e.fromName}</p>
        <div className="flex flex-wrap items-end gap-2">
          <PlaceLink id={e.placeId} locations={locations} onLocate={onLocate} />
          {e.mine && <button className="btn-quiet mt-2 text-bad" onClick={() => remove(e)}>Remove</button>}
        </div>
      </article>
    ))}
    {!events.length && !adding && <p className="py-8 text-center text-muted">No upcoming events.{me.role === 'teacher' ? ' Add one and students of the chosen years will see it.' : ' Events your teachers add show up here.'}</p>}
  </>;
};

const PushSwitch: React.FC = () => {
  const [on, setOn] = useState<boolean | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { currentPush().then(s => setOn(!!s), () => setOn(false)); }, []);
  const phone = /iPhone|iPad/.test(navigator.userAgent);
  if (!pushSupported()) return <p className="rounded-2xl bg-surface p-4 text-sm text-muted">{phone ? 'To get notifications on iPhone, tap Share, then “Add to Home Screen”, and open the app from there.' : 'This browser does not support notifications.'}</p>;
  const change = async () => {
    setBusy(true); setError('');
    try { await (on ? turnOffPush() : turnOnPush()); setOn(!on); } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-surface p-4">
      <Bell className="size-5 text-brand" aria-hidden />
      <p className="min-w-40 flex-1 text-sm">{on ? 'Notifications are on for this device.' : 'Get events, notices and messages even when the app is closed.'}</p>
      <button className={on ? 'btn-quiet' : 'btn'} disabled={busy || on === null} onClick={change}>{on ? 'Turn off' : 'Turn on'}</button>
      {error && <p role="alert" className="w-full text-sm text-bad">{error}</p>}
    </div>
  );
};

const AddEvent: React.FC<Props & { onClose: () => void }> = ({ locations, onChanged, onClose }) => {
  const [title, setTitle] = useState('');
  const [starts, setStarts] = useState('');
  const [body, setBody] = useState('');
  const [placeId, setPlaceId] = useState('');
  const [years, setYears] = useState<number[]>(YEARS);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError('');
    try { await api('calendar', 'POST', { title, body, placeId: placeId || null, starts: new Date(starts).getTime(), years }); onChanged(); onClose(); }
    catch (err) { setError((err as Error).message); setBusy(false); }
  };
  return (
    <form onSubmit={save} className="grid gap-4 rounded-2xl bg-surface p-4">
      <label><span className="label">Event name</span><input className="field" required maxLength={100} value={title} onChange={e => setTitle(e.target.value)} /></label>
      <label><span className="label">Date and time</span><input className="field" type="datetime-local" required value={starts} onChange={e => setStarts(e.target.value)} /></label>
      <div role="group" aria-label="Years"><span className="label">Who is it for?</span>
        <div className="flex flex-wrap gap-2">{YEARS.map(y => <button key={y} type="button" className="chip" aria-pressed={years.includes(y)} onClick={() => setYears(years.includes(y) ? years.filter(v => v !== y) : [...years, y].sort())}>{yearName(y)}</button>)}</div></div>
      <label><span className="label">Details (optional)</span><textarea className="field py-2.5" rows={3} maxLength={1000} value={body} onChange={e => setBody(e.target.value)} /></label>
      <PlaceSelect locations={locations} value={placeId} onChange={setPlaceId} label="Add a place (optional)" />
      {error && <p role="alert" className="text-bad">{error}</p>}
      <div className="flex flex-wrap gap-2"><button className="btn" disabled={busy || !years.length}>Add event</button><button type="button" className="btn-quiet" onClick={onClose}>Cancel</button></div>
    </form>
  );
};
