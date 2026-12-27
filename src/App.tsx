import React, { useEffect, useState } from 'react';
import { BookOpen, Compass, Map as MapIcon, MessagesSquare, Moon, Sun } from 'lucide-react';
import { LocationItem } from './types/navigator';
import { INITIAL_LOCATIONS } from './data/locations';
import { NavigateTab } from './components/Navigate/NavigateTab';
import { ConnectTab } from './components/Connect/ConnectTab';
import { GuideTab } from './components/Guide/GuideTab';
import { Account, Person } from './components/Connect/api';
import { DatabaseEditor } from './components/Admin/DatabaseEditor';

const STORE = 'gniot_places_v2';
type Tab = 'map' | 'connect' | 'guide';
const isTab = (t: unknown): t is Tab => t === 'map' || t === 'connect' || t === 'guide';

export const App: React.FC = () => {
  const [locations, setLocations] = useState<LocationItem[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE) ?? 'null');
      if (Array.isArray(saved) && saved.length) return saved;
    } catch { /* fall back to the built-in list */ }
    return INITIAL_LOCATIONS;
  });
  const [tab, setTab] = useState<Tab>(() => {
    const asked = new URLSearchParams(window.location.search).get('tab');
    return isTab(asked) ? asked : 'map';
  });
  const [session, setSession] = useState<{ me: Account | null; people: Person[] }>({ me: null, people: [] });
  const [guideTick, setGuideTick] = useState(0);
  const [openChat, setOpenChat] = useState<{ id: number; at: number } | null>(null);
  const [offline, setOffline] = useState(!navigator.onLine);
  const [unread, setUnread] = useState(0);
  const [request, setRequest] = useState<{ placeId: string; room?: string; at: number } | null>(null);
  const [editing, setEditing] = useState<LocationItem | null>(null);
  const [isDark, setIsDark] = useState(() => {
    const saved = localStorage.getItem('gniot_theme');
    return saved ? saved === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
  });
  useEffect(() => {
    const lost = () => setOffline(true), back = () => setOffline(false);
    const reach = (e: Event) => setOffline(!(e as CustomEvent<boolean>).detail);
    const fromNotification = (e: MessageEvent) => { if (isTab(e.data?.tab)) setTab(e.data.tab); };
    window.addEventListener('offline', lost); window.addEventListener('online', back); window.addEventListener('gniot-reachable', reach);
    navigator.serviceWorker?.addEventListener('message', fromNotification);
    return () => {
      window.removeEventListener('offline', lost); window.removeEventListener('online', back); window.removeEventListener('gniot-reachable', reach);
      navigator.serviceWorker?.removeEventListener('message', fromNotification);
    };
  }, []);
  useEffect(() => { document.documentElement.classList.toggle('dark', isDark); }, [isDark]);

  const saveLocations = (next: LocationItem[]) => {
    setLocations(next);
    localStorage.setItem(STORE, JSON.stringify(next));
  };

  const locate = (placeId: string, room?: string) => { setRequest({ placeId, room, at: Date.now() }); setTab('map'); };
  const tabs = [{ id: 'map' as const, label: 'Map', icon: MapIcon }, { id: 'connect' as const, label: 'Connect', icon: MessagesSquare }, { id: 'guide' as const, label: 'Guide', icon: BookOpen }];
  return (
    <div className="flex h-dvh flex-col">
      <header className="flex h-14 shrink-0 items-center gap-6 border-b border-line bg-surface px-4">
        <h1 className="flex items-center gap-2 text-lg font-extrabold tracking-tight"><Compass className="size-6 text-brand" aria-hidden /> GNIOT Navigator</h1>
        <button className="icon-btn order-last ml-auto" aria-label={isDark ? 'Use light theme' : 'Use dark theme'}
          onClick={() => { localStorage.setItem('gniot_theme', isDark ? 'light' : 'dark'); setIsDark(!isDark); }}>
          {isDark ? <Sun className="size-5" /> : <Moon className="size-5" />}
        </button>
        <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 flex h-16 border-t border-line bg-surface md:static md:h-full md:gap-1 md:border-0">
          {tabs.map(t => (
            <button key={t.id} onClick={() => setTab(t.id)} aria-current={tab === t.id ? 'page' : undefined}
              className={`flex flex-1 flex-col items-center justify-center gap-0.5 text-sm font-semibold md:flex-row md:gap-2 md:border-b-2 md:px-4 ${tab === t.id ? 'border-brand text-brand' : 'border-transparent text-muted'}`}>
              <span className="relative"><t.icon className="size-5" aria-hidden />
                {t.id === 'connect' && unread > 0 && <span className="absolute -right-3 -top-2 min-w-5 rounded-full bg-bad px-1 text-center text-xs font-bold leading-5 text-surface">{unread}</span>}
              </span>{t.label}
            </button>
          ))}
        </nav>
      </header>
      {offline && <p role="status" className="shrink-0 bg-ink px-4 py-1.5 text-center text-sm text-surface">You are offline. The map and your saved details still work.</p>}
      <main className="min-h-0 flex-1 pb-16 md:pb-0">
        <div className={tab === 'map' ? 'h-full' : 'hidden'}>
          <NavigateTab locations={locations} isDark={isDark} visible={tab === 'map'} request={request} onEdit={setEditing} />
        </div>
        <div className={tab === 'connect' ? 'h-full' : 'hidden'}>
          <ConnectTab locations={locations} visible={tab === 'connect'} onUnread={setUnread} onLocate={locate} openChat={openChat}
            onSession={(me, people) => setSession({ me, people })} onGuideChange={() => setGuideTick(t => t + 1)} />
        </div>
        <div className={tab === 'guide' ? 'h-full' : 'hidden'}>
          <GuideTab {...session} locations={locations} tick={guideTick} onLocate={locate} onLogin={() => setTab('connect')} onMessage={id => { setOpenChat({ id, at: Date.now() }); setTab('connect'); }} />
        </div>
      </main>
      {editing && (
        <DatabaseEditor locations={locations} onUpdateLocations={saveLocations} initialEditLocation={editing} onClose={() => setEditing(null)}
          onResetDefaults={() => { if (confirm('Remove your corrections and go back to the original places?')) { localStorage.removeItem(STORE); setLocations(INITIAL_LOCATIONS); setEditing(null); } }} />
      )}
    </div>
  );
};
export default App;
