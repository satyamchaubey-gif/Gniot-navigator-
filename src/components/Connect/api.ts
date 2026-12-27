export type Group = 'Physics' | 'Chemistry';
export interface TeacherProfile { years: number[]; groups: Group[]; placeId: string; room: string; subject: string }
export interface StudentProfile { year: number; course: string; group: Group | null }
interface Base { id: number; name: string; email?: string }
export type Account = Base & ({ role: 'teacher'; profile: TeacherProfile | null } | { role: 'student'; profile: StudentProfile | null });
export type Person = Base & { unread: number; last: { body: string; created: number } | null } &
  ({ role: 'teacher'; profile: TeacherProfile } | { role: 'student'; profile: StudentProfile });
export interface Message { id: number; fromId: number; body: string; placeId: string | null; created: number }
export type NoticeKind = 'notice' | 'question' | 'task';
export interface Notice {
  id: number; fromId: number; fromName: string; subject?: string; kind: NoticeKind; body: string; placeId: string | null;
  years: number[]; course: string | null; group: Group | null; created: number; done: boolean;
  audience?: { id: number; name: string; done: boolean }[];
}

export interface CampusEvent { id: number; title: string; body: string | null; placeId: string | null; starts: number; years: number[]; fromName: string; mine: boolean }
export interface Ticket { id: number; topic: string; question: string; created: number; answer: string | null; answeredBy: string | null; fromName: string; mine: boolean }
export const TOPICS = ['Hostel', 'Fees', 'Exams', 'Library', 'IT and Wi-Fi', 'Transport', 'Other'];

// The last copy of these lists stays on the device for offline use, and is removed on log out.
const KEEP = ['me', 'people', 'notices', 'calendar', 'help'];
const saveKey = (path: string) => `gniot_saved_${path}`;
export const forgetSaved = () => KEEP.forEach(p => localStorage.removeItem(saveKey(p)));
const report = (reachable: boolean) => window.dispatchEvent(new CustomEvent('gniot-reachable', { detail: reachable }));

export class ApiError extends Error { constructor(message: string, readonly status: number) { super(message); } }

export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const keep = method === 'GET' && KEEP.includes(path);
  let res: Response;
  try {
    res = await fetch(`/api/${path}`, { method, ...(method !== 'GET' && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}) }) });
  } catch {
    report(false);
    const saved = keep && localStorage.getItem(saveKey(path));
    if (saved) return JSON.parse(saved);
    throw new ApiError('Cannot reach the server. Check your connection and try again.', 0);
  }
  report(true);
  if (!res.headers.get('content-type')?.includes('application/json')) throw new ApiError('The Connect server is not running right now.', 0);
  const data = await res.json();
  if (res.status === 401 || (path === 'me' && data === null)) forgetSaved();
  if (!res.ok) throw new ApiError(data.error ?? 'Something went wrong. Try again.', res.status);
  if (keep && data !== null) try { localStorage.setItem(saveKey(path), JSON.stringify(data)); } catch { /* storage full: online use is unaffected */ }
  return data;
}

export const COURSES = ['B.Tech CSE', 'B.Tech CSE (AI & ML)', 'B.Tech IT', 'B.Tech ECE', 'B.Tech EE', 'B.Tech ME', 'B.Tech CE', 'BCA', 'BBA', 'B.Com', 'MCA', 'MBA', 'PGDM'];
export const YEARS = [1, 2, 3, 4];
export const yearName = (y: number) => ['', '1st year', '2nd year', '3rd year', '4th year'][y];
export const yearsText = (ys: number[]) => (ys.length === 4 ? 'All years' : ys.map(yearName).join(', '));

export const teaches = (t: TeacherProfile, s: StudentProfile) => t.years.includes(s.year) && (s.year !== 1 || (!!s.group && t.groups.includes(s.group)));

export function describe(p: Pick<Person, 'role' | 'profile'>): string {
  if (p.role === 'teacher') {
    const t = p.profile as TeacherProfile;
    return `${t.subject} · ${yearsText(t.years)}${t.groups.length ? ` (${t.groups.join(' and ')} group)` : ''}`;
  }
  const s = p.profile as StudentProfile;
  return `${s.course} · ${yearName(s.year)}${s.group ? ` · ${s.group} group` : ''}`;
}

export function when(ms: number): string {
  const d = new Date(ms);
  return d.toDateString() === new Date().toDateString()
    ? d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    : d.toLocaleDateString([], { day: 'numeric', month: 'short' });
}
