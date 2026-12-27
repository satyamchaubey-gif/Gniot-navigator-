import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, MapPin, Navigation, Send, X } from 'lucide-react';
import { LocationItem } from '../../types/navigator';
import { api, describe, Message, Person, TeacherProfile, when } from './api';

export const PlaceSelect: React.FC<{ locations: LocationItem[]; value: string; onChange: (id: string) => void; label: string }> = ({ locations, value, onChange, label }) => (
  <select className="field" aria-label={label} value={value} onChange={e => onChange(e.target.value)}>
    <option value="">{label}</option>
    {[...locations].sort((a, b) => a.name.localeCompare(b.name)).map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
  </select>
);

export const PlaceLink: React.FC<{ id: string | null; locations: LocationItem[]; onLocate: (id: string) => void }> = ({ id, locations, onLocate }) => {
  const place = id && locations.find(l => l.id === id);
  return place ? <button className="btn-quiet mt-2" onClick={() => onLocate(place.id)}><Navigation className="size-4 text-brand" aria-hidden /> Directions to {place.name}</button> : null;
};

interface Props {
  person: Person; meId: number; locations: LocationItem[]; onLocate: (id: string, room?: string) => void; onBack: () => void;
  /** Goes up whenever the server reports a new message. */
  tick: number; visible: boolean; startWith: string; onRead: () => void;
}

export const Chat: React.FC<Props> = ({ person, meId, locations, onLocate, onBack, tick, visible, startWith, onRead }) => {
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [draft, setDraft] = useState(startWith);
  const [placeId, setPlaceId] = useState('');
  const [attaching, setAttaching] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try { setMessages(await api<Message[]>(`chats/${person.id}`)); setError(''); onRead(); } catch (e) { setError((e as Error).message); }
  }, [person.id]);
  // Loading marks messages as read, so wait until the chat is really on screen.
  useEffect(() => { if (visible) load(); }, [load, tick, visible]);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [messages?.length]);

  const send = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!draft.trim() || busy) return;
    setBusy(true);
    try {
      await api(`chats/${person.id}`, 'POST', { body: draft, placeId: placeId || null });
      setDraft(''); setPlaceId(''); setAttaching(false);
      await load();
    } catch (err) { setError((err as Error).message); }
    setBusy(false);
  };

  const teacher = person.role === 'teacher' ? (person.profile as TeacherProfile) : null;
  const cabin = teacher && locations.find(l => l.id === teacher.placeId);
  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center gap-2 border-b border-line bg-surface p-2 md:pl-4">
        <button className="icon-btn md:hidden" aria-label="Back to people" onClick={onBack}><ArrowLeft className="size-5" /></button>
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-bold">{person.name}</h2>
          <p className="text-sm text-muted">{describe(person)}</p>
          {teacher && <p className="text-sm text-muted">Sits in {cabin ? `${cabin.name}, ` : ''}room {teacher.room}</p>}
          {person.role === 'student' && person.email && <p className="truncate text-sm text-muted">{person.email}</p>}
        </div>
        {cabin && <button className="btn-quiet" onClick={() => onLocate(cabin.id, `room ${teacher!.room}, ${person.name}`)}><Navigation className="size-4 text-brand" aria-hidden /> Locate</button>}
      </header>
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-4" aria-live="polite">
        {messages?.length === 0 && <p className="m-auto text-muted">No messages yet. Say hello to {person.name}.</p>}
        {messages?.map(m => {
          const mine = m.fromId === meId;
          return (
            <div key={m.id} className={`max-w-[85%] ${mine ? 'self-end' : 'self-start'}`}>
              <p className={`whitespace-pre-wrap break-words rounded-2xl px-4 py-2.5 ${mine ? 'rounded-br-md bg-brand text-on-brand' : 'rounded-bl-md bg-surface'}`}>{m.body}</p>
              <PlaceLink id={m.placeId} locations={locations} onLocate={onLocate} />
              <p className={`mt-1 text-xs text-muted ${mine ? 'text-right' : ''}`}>{when(m.created)}</p>
            </div>
          );
        })}
        <div ref={end} />
      </div>
      <form onSubmit={send} className="border-t border-line bg-surface p-3">
        {error && <p role="alert" className="mb-2 text-bad">{error}</p>}
        {attaching && (
          <div className="mb-2 flex gap-1">
            <PlaceSelect locations={locations} value={placeId} onChange={setPlaceId} label="Choose a place to send" />
            <button type="button" className="icon-btn" aria-label="Remove place" onClick={() => { setAttaching(false); setPlaceId(''); }}><X className="size-5" /></button>
          </div>
        )}
        <div className="flex items-end gap-1">
          <button type="button" className="icon-btn" aria-label="Add a place" onClick={() => setAttaching(true)}><MapPin className="size-5" /></button>
          <textarea className="field max-h-32 resize-none py-2.5 [field-sizing:content]" rows={1} aria-label={`Message ${person.name}`} placeholder="Message" maxLength={2000} value={draft}
            onChange={e => setDraft(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} />
          <button className="btn px-3" aria-label="Send" disabled={!draft.trim() || busy}><Send className="size-5" /></button>
        </div>
      </form>
    </div>
  );
};
