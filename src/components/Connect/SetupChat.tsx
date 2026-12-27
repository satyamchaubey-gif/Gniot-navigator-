import React, { useEffect, useRef, useState } from 'react';
import { LocationItem } from '../../types/navigator';
import { groupByBuilding } from '../../utils/places';
import { Account, api, COURSES, Group, YEARS, yearName, yearsText } from './api';

interface Answers { years?: number[]; groups?: Group[]; placeId?: string; room?: string; subject?: string; year?: number; course?: string; group?: Group }
type Key = 'years' | 'groups' | 'place' | 'room' | 'subject' | 'year' | 'course' | 'group';

const QUESTIONS: Record<Key, string> = {
  years: 'Which year’s students do you teach? Choose all that apply.',
  groups: 'Which first-year group do you teach?',
  place: 'Which building do you sit in?',
  room: 'And which room? For example, B-204.',
  subject: 'What subject do you teach?',
  year: 'Which year are you in?',
  course: 'Which course are you doing?',
  group: 'First year is split into two groups. Which one are you in?'
};

/** Only first years have a Physics or Chemistry group, so later years are never asked. */
function questionsFor(role: Account['role'], a: Answers): Key[] {
  if (role === 'teacher') return ['years', ...(a.years?.includes(1) ? ['groups' as const] : []), 'place', 'room', 'subject'];
  return ['year', 'course', ...(a.year === 1 ? ['group' as const] : [])];
}

export const SetupChat: React.FC<{ me: Account; locations: LocationItem[]; onDone: (a: Account) => void; onCancel?: () => void }> = ({ me, locations, onDone, onCancel }) => {
  const [answers, setAnswers] = useState<Answers>({});
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState('');
  const [picked, setPicked] = useState<number[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const buildings = groupByBuilding(locations).filter(b => !['Entrances & Gates', 'Transit & Connectivity', 'Campus Grounds'].includes(b.main.category));
  const keys = questionsFor(me.role, answers);
  const current = keys[step] as Key | undefined;
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [step]);

  const answer = (a: Answers) => { setAnswers({ ...answers, ...a }); setStep(step + 1); setDraft(''); setError(''); };
  const spoken = (k: Key): string => {
    const a = answers;
    switch (k) {
      case 'years': return yearsText(a.years!);
      case 'groups': return a.groups!.length === 2 ? 'Both groups' : a.groups![0];
      case 'place': return buildings.find(b => b.main.id === a.placeId)?.main.name ?? '';
      case 'year': return yearName(a.year!);
      default: return a[k] ?? '';
    }
  };
  const save = async () => {
    setBusy(true); setError('');
    try { onDone(await api<Account>('profile', 'PUT', answers)); } catch (e) { setError((e as Error).message); setBusy(false); }
  };
  const choice = (label: string, a: Answers) => <button key={label} className="chip" onClick={() => answer(a)}>{label}</button>;
  const typed = (key: 'room' | 'subject' | 'course', label: string, max: number) => (
    <form className="flex w-full gap-2" onSubmit={e => { e.preventDefault(); if (draft.trim()) answer({ [key]: draft.trim() }); }}>
      <input key={key} autoFocus={key !== 'course'} className="field" aria-label={label} placeholder={label} maxLength={max} value={draft} onChange={e => setDraft(e.target.value)} />
      <button className="btn" disabled={!draft.trim()}>Send</button>
    </form>
  );
  const groupChoices = (both: boolean) => (['Physics', 'Chemistry'] as Group[]).map(g => choice(g, both ? { groups: [g] } : { group: g }));

  const inputs: Record<Key, () => React.ReactNode> = {
    years: () => <>
      {YEARS.map(y => <button key={y} className="chip" aria-pressed={picked.includes(y)} onClick={() => setPicked(picked.includes(y) ? picked.filter(p => p !== y) : [...picked, y].sort())}>{yearName(y)}</button>)}
      <button className="btn" disabled={!picked.length} onClick={() => answer({ years: picked })}>Send</button>
    </>,
    groups: () => <>{groupChoices(true)}{choice('Both groups', { groups: ['Physics', 'Chemistry'] })}</>,
    place: () => buildings.map(b => choice(b.main.name, { placeId: b.main.id })),
    room: () => typed('room', 'Room number', 40),
    subject: () => typed('subject', 'Subject', 80),
    year: () => YEARS.map(y => choice(yearName(y), { year: y })),
    course: () => <>{COURSES.map(c => choice(c, { course: c }))}{typed('course', 'Another course', 60)}</>,
    group: () => groupChoices(false)
  };

  const bot = 'max-w-[85%] self-start rounded-2xl rounded-bl-md bg-surface px-4 py-2.5';
  return (
    <div className="mx-auto flex h-full max-w-2xl flex-col">
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4" aria-live="polite">
        <p className={bot}>Hi {me.name.split(' ')[0]}! A few quick questions so the right {me.role === 'teacher' ? 'students' : 'teachers'} can find you.</p>
        {keys.slice(0, step + 1).map((k, i) => (
          <React.Fragment key={k}>
            <p className={bot}>{QUESTIONS[k]}</p>
            {i < step && <p className="max-w-[85%] self-end rounded-2xl rounded-br-md bg-brand px-4 py-2.5 text-on-brand">{spoken(k)}</p>}
          </React.Fragment>
        ))}
        {!current && <p className={bot}>All set. {me.role === 'teacher' ? 'Students will see your subject, years and room.' : 'Teachers will see your college email, course and year.'} Save it?</p>}
        <div ref={end} />
      </div>
      <div className="border-t border-line bg-surface p-4">
        {error && <p role="alert" className="mb-2 text-bad">{error}</p>}
        <div className="flex max-h-56 flex-wrap items-center gap-2 overflow-y-auto">
          {current ? inputs[current]() : <button className="btn" disabled={busy} onClick={save}>Save my details</button>}
        </div>
        <div className="mt-3 flex gap-4 text-sm font-semibold text-brand">
          {step > 0 && <button className="min-h-10" onClick={() => { setStep(step - 1); setDraft(''); }}>Change last answer</button>}
          {onCancel && <button className="min-h-10" onClick={onCancel}>Cancel</button>}
        </div>
      </div>
    </div>
  );
};
