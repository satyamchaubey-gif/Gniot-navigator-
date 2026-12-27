import React, { useMemo, useState } from 'react';
import {
  ArrowLeft, ArrowUp, ArrowUpDown, CheckCircle2, ChevronDown, ChevronUp, CornerUpLeft, CornerUpRight, Flag, LucideIcon,
  MapPin, Navigation, Pencil, Search, Share2, Undo2, X
} from 'lucide-react';
import { CampusRoute, LocationItem, Turn } from '../../types/navigator';
import { CATEGORIES } from '../../data/locations';
import { performNaturalSearch } from '../../utils/searchEngine';
import { groupByBuilding, placeLine } from '../../utils/places';
import { formatDistance, progressOnRoute } from '../../utils/navigationRouter';

export const ME = 'me';
const TURN_ICON: Record<Turn, LucideIcon> = { start: ArrowUp, straight: ArrowUp, left: CornerUpLeft, right: CornerUpRight, back: Undo2, arrive: Flag };

interface Props {
  locations: LocationItem[];
  selected: LocationItem | null;
  onSelect: (loc: LocationItem | null) => void;
  directions: { fromId: string; toId: string } | null;
  onDirections: (d: { fromId: string; toId: string } | null) => void;
  route: CampusRoute | null;
  routeProblem: string | null;
  onStart: () => void;
  onEdit: (loc: LocationItem) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const NavigatePanel: React.FC<Props> = props => {
  const { locations, selected, onSelect, directions, onDirections, open, onOpenChange } = props;
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const results = useMemo(() => {
    const found = performNaturalSearch(query, locations).map(r => r.location);
    // A search looks everywhere; the category only narrows browsing.
    return query.trim() || category === 'All' ? found : found.filter(l => l.category === category);
  }, [query, category, locations]);

  const choose = (loc: LocationItem) => { onSelect(loc); onOpenChange(true); };

  let body: React.ReactNode;
  if (directions) body = <Directions {...props} directions={directions} />;
  else if (selected) body = <PlaceDetails {...props} place={selected} />;
  else body = (
    <>
      {!query.trim() && (
        <div className="flex shrink-0 gap-2 overflow-x-auto px-4 pb-3 [scrollbar-width:none]">
          {CATEGORIES.map(c => <button key={c} className="chip" aria-pressed={c === category} onClick={() => setCategory(c)}>{c}</button>)}
        </div>
      )}
      <ul className="min-h-0 flex-1 overflow-y-auto border-t border-line">
        {results.map(loc => (
          <li key={loc.id} className="border-b border-line last:border-0">
            <button onClick={() => choose(loc)} className="flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-sunken">
              <MapPin className="size-5 shrink-0 text-muted" aria-hidden />
              <span className="min-w-0">
                <span className="block font-semibold">{loc.name}</span>
                <span className="block truncate text-sm text-muted">{placeLine(loc) || loc.category}</span>
              </span>
            </button>
          </li>
        ))}
        {!results.length && <li className="px-4 py-8 text-center text-muted">Nothing on the campus list matches “{query.trim()}”. Try a block name or a lab.</li>}
      </ul>
    </>
  );

  const browsing = !directions && !selected;
  return (
    <>
      {browsing && (
        <div className="absolute inset-x-3 top-3 z-20 md:left-4 md:right-auto md:w-96">
          <div className="flex items-center rounded-2xl bg-surface shadow-lg">
            <Search className="ml-4 size-5 shrink-0 text-muted" aria-hidden />
            <input value={query} onChange={e => { setQuery(e.target.value); onOpenChange(true); }} onFocus={() => onOpenChange(true)}
              onKeyDown={e => { if (e.key === 'Enter' && results[0]) choose(results[0]); }}
              aria-label="Search campus" placeholder="Search GNIOT campus"
              className="h-13 min-w-0 flex-1 rounded-2xl bg-transparent px-3 text-base outline-offset-0" />
            {query && <button className="icon-btn mr-1" aria-label="Clear search" onClick={() => setQuery('')}><X className="size-5" /></button>}
          </div>
        </div>
      )}
      <section aria-label="Places and directions"
        className={`absolute inset-x-0 bottom-0 z-10 flex flex-col overflow-hidden rounded-t-2xl bg-surface shadow-[0_-4px_20px_rgb(0_0_0/.18)] md:inset-x-auto md:bottom-4 md:left-4 md:w-96 md:rounded-2xl md:shadow-lg ${browsing ? 'md:top-20 md:max-h-none' : 'md:top-4 md:bottom-auto md:max-h-[calc(100%-2rem)]'} ${open ? 'max-h-[62%]' : 'max-h-14'}`}>
        <button onClick={() => onOpenChange(!open)} aria-expanded={open}
          className="flex h-14 shrink-0 items-center justify-between px-4 text-left font-bold md:hidden">
          {directions ? 'Directions' : selected ? selected.name : 'Places on campus'}
          {open ? <ChevronDown className="size-5" aria-hidden /> : <ChevronUp className="size-5" aria-hidden />}
        </button>
        <div className="flex min-h-0 flex-1 flex-col md:pt-4">{body}</div>
      </section>
    </>
  );
};

const PlaceDetails: React.FC<Props & { place: LocationItem }> = ({ place, locations, onSelect, onDirections, onEdit }) => {
  const [shared, setShared] = useState('');
  const building = groupByBuilding(locations).find(b => b.id === place.buildingId);
  const others = building ? [building.main, ...building.rooms].filter(l => l.id !== place.id) : [];

  const share = async () => {
    const url = `${window.location.origin}/?place=${encodeURIComponent(place.id)}`;
    try {
      if (navigator.share) await navigator.share({ title: `${place.name}, GNIOT`, url });
      else { await navigator.clipboard.writeText(url); setShared('Link copied'); }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setShared(url);
    }
  };

  return (
    <div className="overflow-y-auto px-4 pb-5">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h2 className="hidden text-xl font-bold md:block">{place.name}</h2>
          <p className="text-muted">{placeLine(place) || place.category}</p>
        </div>
        <button className="icon-btn -mt-2" aria-label="Close" onClick={() => onSelect(null)}><X className="size-5" /></button>
      </div>
      <p className={`mt-2 flex items-center gap-1.5 text-sm ${place.verificationStatus === 'verified' ? 'text-good' : 'text-muted'}`}>
        {place.verificationStatus === 'verified' ? <><CheckCircle2 className="size-4" aria-hidden /> Position confirmed</> : <><MapPin className="size-4" aria-hidden /> Approximate position</>}
      </p>
      <div className="mt-4 flex gap-2">
        <button className="btn flex-1" onClick={() => onDirections({ fromId: ME, toId: place.id })}><Navigation className="size-4" aria-hidden /> Directions</button>
        <button className="btn-quiet px-3" aria-label="Share this place" onClick={share}><Share2 className="size-5" /></button>
        <button className="btn-quiet px-3" aria-label="Correct this place" onClick={() => onEdit(place)}><Pencil className="size-5" /></button>
      </div>
      {shared && <p role="status" className="mt-2 break-all text-sm text-good">{shared}</p>}
      <p className="mt-4 leading-relaxed">{place.description}</p>
      {others.length > 0 && (
        <>
          <h3 className="mt-5 font-bold">Also in this building</h3>
          <ul className="mt-1">
            {others.map(l => (
              <li key={l.id}><button onClick={() => onSelect(l)} className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg text-left hover:bg-sunken">
                <span className="font-medium">{l.name}</span><span className="text-right text-sm text-muted">{[l.floor, l.roomNumber].filter(Boolean).join(' · ')}</span>
              </button></li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
};

const Directions: React.FC<Props & { directions: { fromId: string; toId: string } }> = ({ directions, locations, onDirections, onSelect, route, routeProblem, onStart }) => {
  const { fromId, toId } = directions;
  const sorted = [...locations].sort((a, b) => a.name.localeCompare(b.name));
  const options = sorted.map(l => <option key={l.id} value={l.id}>{l.name}</option>);
  return (
    <div className="flex min-h-0 flex-col">
      <div className="flex shrink-0 items-center gap-1 px-2">
        <button className="icon-btn" aria-label="Back to place" onClick={() => { onSelect(locations.find(l => l.id === toId) ?? null); onDirections(null); }}><ArrowLeft className="size-5" /></button>
        <div className="grid min-w-0 flex-1 gap-2">
          <select aria-label="Start from" className="field" value={fromId} onChange={e => onDirections({ fromId: e.target.value, toId })}>
            <option value={ME}>My location</option>{options}
          </select>
          <select aria-label="Go to" className="field" value={toId} onChange={e => onDirections({ fromId, toId: e.target.value })}>{options}</select>
        </div>
        <button className="icon-btn" aria-label="Swap start and destination" disabled={fromId === ME} onClick={() => onDirections({ fromId: toId, toId: fromId })}><ArrowUpDown className="size-5" /></button>
      </div>
      {routeProblem && <p role="status" className="px-4 py-4 text-muted">{routeProblem}</p>}
      {route && (
        <>
          <div className="mt-3 flex shrink-0 items-center justify-between gap-3 border-y border-line px-4 py-3">
            <p><strong className="text-xl">{route.walkingMinutes} min</strong> <span className="text-muted">({formatDistance(route.totalDistanceMeters)})</span></p>
            {fromId === ME && <button className="btn" onClick={onStart}><Navigation className="size-4" aria-hidden /> Start</button>}
          </div>
          <ol className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
            {route.steps.map((s, i) => {
              const Icon = TURN_ICON[s.turn];
              return (
                <li key={i} className="flex items-center gap-3 border-b border-line py-3 last:border-0">
                  <Icon className="size-5 shrink-0 text-brand" aria-hidden />
                  <span className="flex-1">{s.instruction}</span>
                  {s.distanceMeters >= 1 && <span className="text-sm text-muted">{formatDistance(s.distanceMeters)}</span>}
                </li>
              );
            })}
          </ol>
        </>
      )}
    </div>
  );
};

export const LiveGuidance: React.FC<{ progress: ReturnType<typeof progressOnRoute>; destination: LocationItem; arrived: boolean; note: string | null; onEnd: () => void }> =
  ({ progress, destination, arrived, note, onEnd }) => {
    const Icon = arrived ? Flag : TURN_ICON[progress.next.turn];
    const inside = [destination.floor, destination.roomNumber].filter(Boolean).join(', ');
    return (
      <>
        <div role="status" className="absolute inset-x-3 top-3 z-20 flex items-center gap-4 rounded-2xl bg-[#14532d] p-4 text-white shadow-lg md:left-4 md:right-auto md:w-96">
          <Icon className="size-9 shrink-0" aria-hidden />
          <div>
            {!arrived && <p className="text-2xl font-bold">{formatDistance(progress.toNext)}</p>}
            <p className="text-lg font-semibold leading-snug">{arrived ? `You are at ${destination.name}` : progress.next.instruction}</p>
            {arrived && inside && <p>Go to {inside}</p>}
          </div>
        </div>
        <div className="absolute inset-x-0 bottom-0 z-20 flex items-center justify-between gap-4 rounded-t-2xl bg-surface p-4 shadow-[0_-4px_20px_rgb(0_0_0/.18)] md:bottom-4 md:left-4 md:right-auto md:w-96 md:rounded-2xl">
          <div>
            <p className="text-xl font-bold">{arrived ? 'Arrived' : `${progress.minutes} min`}</p>
            <p className="text-sm text-muted">{note ?? (arrived ? destination.buildingName : `${formatDistance(progress.remaining)} to ${destination.name}`)}</p>
          </div>
          <button className="btn-quiet" onClick={onEnd}>{arrived ? 'Done' : 'End'}</button>
        </div>
      </>
    );
  };
