import { LatLng, LocationItem } from '../types/navigator';

// The entry that stands for the whole building when several rooms share one.
const MAIN_ENTRY = new Set(['block-a', 'block-b', 'block-c', 'block-d', 'gims-pgdm', 'shriram-library', 'gips-block']);

export interface Building { id: string; main: LocationItem; rooms: LocationItem[] }

export function groupByBuilding(locations: LocationItem[]): Building[] {
  const groups = new Map<string, LocationItem[]>();
  for (const loc of locations) groups.set(loc.buildingId, [...(groups.get(loc.buildingId) ?? []), loc]);
  return [...groups].map(([id, items]) => {
    const main = items.find(l => MAIN_ENTRY.has(l.id)) ?? items[0];
    return { id, main, rooms: items.filter(l => l !== main) };
  });
}

export const positionOf = (loc: LocationItem): LatLng | null =>
  loc.coordinates ? [loc.coordinates.lat, loc.coordinates.lng] : null;

export const placeLine = (loc: LocationItem) =>
  [loc.buildingName !== loc.name && loc.buildingName, loc.floor, loc.roomNumber].filter(Boolean).join(' · ');
