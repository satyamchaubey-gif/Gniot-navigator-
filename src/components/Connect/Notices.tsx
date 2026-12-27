import React, { useState } from 'react';
import { Check, Plus } from 'lucide-react';
import { LocationItem } from '../../types/navigator';
import { Account, api, COURSES, Group, Notice, NoticeKind, Person, StudentProfile, TeacherProfile, when, YEARS, yearName, yearsText } from './api';
import { PlaceLink, PlaceSelect } from './Chat';

const KIND: Record<NoticeKind, { label: string; done: string; doneBy: string }> = {
  notice: { label: 'Notice', done: 'Got it', doneBy: 'have seen this' },
  question: { label: 'Question', done: 'Got it', doneBy: 'have seen this' },
  task: { label: 'Task', done: 'Mark as done', doneBy: 'have done this' }
};

interface Props { me: Account; people: Person[]; notices: Notice[]; locations: LocationItem[]; onLocate: (id: string) => void; onReply: (teacherId: number, quote: string) => void; onChanged: () => void }

export const Notices: React.FC<Props> = props => {
  const { me, notices, locations, onLocate, onReply, onChanged } = props;
  const [writing, setWriting] = useState(false);
  const [error, setError] = useState('');
  const ack = async (id: number) => { try { await api(`notices/${id}/ack`, 'POST'); setError(''); onChanged(); } catch (e) { setError((e as Error).message); } };
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto grid max-w-2xl gap-3 p-4">
        {me.role === 'teacher' && (writing ? <Composer {...props} onClose={() => setWriting(false)} /> : <button className="btn justify-self-start" onClick={() => setWriting(true)}><Plus className="size-5" aria-hidden /> Send to a class</button>)}
        {error && <p role="alert" className="text-bad">{error}</p>}
        {!notices.length && !writing && <p className="py-10 text-center text-muted">{me.role === 'teacher' ? 'Nothing sent yet. Use “Send to a class” to reach a whole year or group at once.' : 'No notices yet. Anything your teachers send to your class shows up here.'}</p>}
        {notices.map(n => {
          const kind = KIND[n.kind];
          const doneCount = n.audience?.filter(a => a.done).length ?? 0;
          return (
            <article key={n.id} className="rounded-2xl bg-surface p-4">
              <p className="flex flex-wrap justify-between gap-x-3 text-sm text-muted">
                <span><strong className="text-ink">{kind.label}</strong> {n.audience ? `to ${yearsText(n.years)}${n.course ? `, ${n.course}` : ''}${n.group ? `, ${n.group} group` : ''}` : `from ${n.fromName}${n.subject ? ` (${n.subject})` : ''}`}</span>
                <span>{when(n.created)}</span>
              </p>
              <p className="mt-2 whitespace-pre-wrap break-words">{n.body}</p>
              <PlaceLink id={n.placeId} locations={locations} onLocate={onLocate} />
              {n.audience ? (
                <details className="mt-3 text-sm">
                  <summary className="min-h-8 font-semibold text-brand">{doneCount} of {n.audience.length} {kind.doneBy}</summary>
                  <ul className="mt-1 grid gap-1 sm:grid-cols-2">
                    {n.audience.map(a => <li key={a.id} className="flex items-center gap-1.5">{a.done ? <Check className="size-4 text-good" aria-label="Yes" /> : <span className="w-4 text-center text-muted" aria-label="Not yet">–</span>}{a.name}</li>)}
                  </ul>
                </details>
              ) : (
                <div className="mt-3 flex gap-2">
                  {n.done ? <span className="inline-flex min-h-11 items-center gap-1.5 px-2 font-semibold text-good"><Check className="size-5" aria-hidden /> {n.kind === 'task' ? 'Done' : 'Seen'}</span>
                    : <button className={n.kind === 'question' ? 'btn-quiet' : 'btn'} onClick={() => ack(n.id)}>{kind.done}</button>}
                  <button className={n.kind === 'question' && !n.done ? 'btn' : 'btn-quiet'} onClick={() => onReply(n.fromId, n.body)}>Reply</button>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
};

const Composer: React.FC<Props & { onClose: () => void }> = ({ me, people, locations, onChanged, onClose }) => {
  const profile = me.profile as TeacherProfile;
  const [kind, setKind] = useState<NoticeKind>('notice');
  const [years, setYears] = useState<number[]>(profile.years);
  const [group, setGroup] = useState<Group | ''>(profile.groups.length === 1 ? profile.groups[0] : '');
  const [course, setCourse] = useState('');
  const [body, setBody] = useState('');
  const [placeId, setPlaceId] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const students = people.filter(p => p.role === 'student').map(p => p.profile as StudentProfile);
  const courses = [...new Set([...COURSES, ...students.map(s => s.course)])];
  const reach = students.filter(s => years.includes(s.year) && (!course || s.course.toLowerCase() === course.toLowerCase()) && (s.year !== 1 || !group || s.group === group)).length;

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError('');
    try { await api('notices', 'POST', { kind, years, group: group || null, course: course || null, body, placeId: placeId || null }); onChanged(); onClose(); }
    catch (err) { setError((err as Error).message); setBusy(false); }
  };
  return (
    <form onSubmit={send} className="grid gap-4 rounded-2xl bg-surface p-4">
      <div role="group" aria-label="Type" className="flex flex-wrap gap-2">
        {(Object.keys(KIND) as NoticeKind[]).map(k => <button key={k} type="button" className="chip" aria-pressed={kind === k} onClick={() => setKind(k)}>{KIND[k].label}</button>)}
      </div>
      <div role="group" aria-label="Years"><span className="label">Which years?</span>
        <div className="flex flex-wrap gap-2">{YEARS.map(y => <button key={y} type="button" className="chip" aria-pressed={years.includes(y)} onClick={() => setYears(years.includes(y) ? years.filter(v => v !== y) : [...years, y].sort())}>{yearName(y)}</button>)}</div>
      </div>
      {years.includes(1) && (
        <div role="group" aria-label="First-year group"><span className="label">First-year group</span>
          <div className="flex flex-wrap gap-2">{(['', 'Physics', 'Chemistry'] as const).map(g => <button key={g} type="button" className="chip" aria-pressed={group === g} onClick={() => setGroup(g)}>{g || 'Both groups'}</button>)}</div>
        </div>
      )}
      <label><span className="label">Course</span>
        <select className="field" value={course} onChange={e => setCourse(e.target.value)}><option value="">All courses</option>{courses.map(c => <option key={c}>{c}</option>)}</select></label>
      <label><span className="label">Message</span><textarea className="field py-2.5" rows={3} required maxLength={2000} value={body} onChange={e => setBody(e.target.value)} /></label>
      <PlaceSelect locations={locations} value={placeId} onChange={setPlaceId} label="Add a place (optional)" />
      {error && <p role="alert" className="text-bad">{error}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn" disabled={busy || !years.length || !body.trim()}>Send to {reach} {reach === 1 ? 'student' : 'students'}</button>
        <button type="button" className="btn-quiet" onClick={onClose}>Cancel</button>
      </div>
      {reach === 0 && <p className="text-sm text-muted">No registered student matches yet. Students who join later will still see it.</p>}
    </form>
  );
};
