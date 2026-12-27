import { CampusRoute, LatLng, LocationItem, RouteStep, Turn } from '../types/navigator';
import { GNIOT_BOUNDARY_COORDINATES } from '../data/locations';
import { PATH_EDGES, PATH_NAMES, PATH_NODES } from '../data/paths';

const WALK_METERS_PER_MIN = 75;
const M_PER_DEG_LAT = 111320;
const M_PER_DEG_LNG = 111320 * Math.cos((28.46 * Math.PI) / 180);

// The area is about 2 km wide, so a flat projection is accurate to well under a metre.
const toXY = ([lat, lng]: LatLng): [number, number] => [lng * M_PER_DEG_LNG, lat * M_PER_DEG_LAT];

export function distanceMeters(a: LatLng, b: LatLng): number {
  const [ax, ay] = toXY(a), [bx, by] = toXY(b);
  return Math.hypot(ax - bx, ay - by);
}

function closestOnSegment(p: LatLng, a: LatLng, b: LatLng): { point: LatLng; distance: number } {
  const [px, py] = toXY(p), [ax, ay] = toXY(a), [bx, by] = toXY(b);
  const dx = bx - ax, dy = by - ay;
  const len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len)) : 0;
  const point: LatLng = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  return { point, distance: distanceMeters(p, point) };
}

const neighbours: { to: number; name: string; length: number }[][] = PATH_NODES.map(() => []);
for (const [a, b, n] of PATH_EDGES) {
  const length = distanceMeters(PATH_NODES[a], PATH_NODES[b]);
  neighbours[a].push({ to: b, name: PATH_NAMES[n], length });
  neighbours[b].push({ to: a, name: PATH_NAMES[n], length });
}

function insideCampus([lat, lng]: LatLng): boolean {
  let inside = false;
  GNIOT_BOUNDARY_COORDINATES.forEach(([aLat, aLng], i, all) => {
    const [bLat, bLng] = all[(i + 1) % all.length];
    if (aLng > lng !== bLng > lng && lat < ((bLat - aLat) * (lng - aLng)) / (bLng - aLng) + aLat) inside = !inside;
  });
  return inside;
}

const CAMPUS_EDGES = PATH_EDGES.filter(e => PATH_NAMES[e[2]] === 'campus road');

function snapToPath(p: LatLng) {
  // Someone inside the fence cannot step onto a public road just because it is closer.
  const edges = insideCampus(p) ? CAMPUS_EDGES : PATH_EDGES;
  let best = { edge: edges[0], point: p, distance: Infinity };
  for (const edge of edges) {
    const hit = closestOnSegment(p, PATH_NODES[edge[0]], PATH_NODES[edge[1]]);
    if (hit.distance < best.distance) best = { edge, ...hit };
  }
  return best;
}

interface Leg { to: LatLng; name: string }

/** Shortest walk along mapped roads (Dijkstra), from one snapped point to another. */
function shortestLegs(start: ReturnType<typeof snapToPath>, end: ReturnType<typeof snapToPath>): Leg[] | null {
  if (start.edge === end.edge) return [{ to: end.point, name: PATH_NAMES[end.edge[2]] }];
  const cost = new Map<number, number>();
  const prev = new Map<number, { from: number; name: string }>();
  const open = new Set<number>();
  for (const n of start.edge.slice(0, 2)) { cost.set(n, distanceMeters(start.point, PATH_NODES[n])); open.add(n); }
  const done = new Set<number>();
  while (open.size) {
    let node = -1;
    for (const n of open) if (node < 0 || cost.get(n)! < cost.get(node)!) node = n;
    open.delete(node);
    done.add(node);
    for (const e of neighbours[node]) {
      const c = cost.get(node)! + e.length;
      if (!done.has(e.to) && c < (cost.get(e.to) ?? Infinity)) {
        cost.set(e.to, c); prev.set(e.to, { from: node, name: e.name }); open.add(e.to);
      }
    }
  }
  const viaCost = (n: number) => (cost.get(n) ?? Infinity) + distanceMeters(PATH_NODES[n], end.point);
  const last = viaCost(end.edge[0]) <= viaCost(end.edge[1]) ? end.edge[0] : end.edge[1];
  if (!isFinite(viaCost(last))) return null;
  const legs: Leg[] = [{ to: end.point, name: PATH_NAMES[end.edge[2]] }];
  let node = last;
  while (prev.has(node)) { const p = prev.get(node)!; legs.unshift({ to: PATH_NODES[node], name: p.name }); node = p.from; }
  legs.unshift({ to: PATH_NODES[node], name: PATH_NAMES[start.edge[2]] });
  return legs;
}

const bearing = (a: LatLng, b: LatLng) => {
  const [ax, ay] = toXY(a), [bx, by] = toXY(b);
  return (Math.atan2(bx - ax, by - ay) * 180) / Math.PI;
};
const compass = (deg: number) => ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round(((deg + 360) % 360) / 45) % 8];

function turnFor(change: number): Turn {
  const d = ((change + 540) % 360) - 180;
  if (Math.abs(d) < 40) return 'straight';
  if (Math.abs(d) > 150) return 'back';
  return d > 0 ? 'right' : 'left';
}

export function buildRoute(from: LatLng, to: LatLng, destination: LocationItem): CampusRoute | null {
  const start = snapToPath(from), end = snapToPath(to);
  const direct = distanceMeters(from, to);
  let legs: Leg[] | null = [{ to, name: destination.name }];
  // Neighbouring places can be closer to each other than either is to a mapped road.
  if (direct > start.distance + end.distance) {
    legs = shortestLegs(start, end);
    if (!legs) return null;
    legs = [{ to: start.point, name: 'the nearest path' }, ...legs, { to, name: destination.name }];
  }

  const path: LatLng[] = [from];
  const parts: { name: string; length: number; heading: number }[] = [];
  for (const leg of legs) {
    const at = path[path.length - 1];
    const length = distanceMeters(at, leg.to);
    if (length < 0.5) continue;
    path.push(leg.to);
    parts.push({ name: leg.name, length, heading: bearing(at, leg.to) });
  }

  const steps: RouteStep[] = [];
  let travelled = 0;
  let heading = 0;
  parts.forEach((part, i) => {
    const turn: Turn = i === 0 ? 'start' : turnFor(part.heading - heading);
    const previous = steps[steps.length - 1];
    // Bends and very short stubs belong to the step before them.
    if (previous && (turn === 'straight' || part.length < 6)) {
      previous.distanceMeters += part.length;
    } else {
      const road = part.name && part.name !== 'road' ? part.name.replace(/^campus road$/, 'the campus road') : '';
      const words = { start: `Head ${compass(part.heading)}`, left: 'Turn left', right: 'Turn right', back: 'Turn around', straight: 'Continue', arrive: '' }[turn];
      const link = turn === 'start' ? (part.name === 'the nearest path' || part.name === destination.name ? ' to ' : ' along ') : part.name === destination.name ? ' to ' : ' onto ';
      steps.push({ turn, instruction: words + (road ? link + road : ''), distanceMeters: part.length, startsAt: travelled });
    }
    // A stub shorter than a stride should not decide which way the next turn goes.
    if (part.length >= 6 || i === 0) heading = part.heading;
    travelled += part.length;
  });
  const inside = [destination.floor, destination.roomNumber].filter(Boolean).join(', ');
  steps.push({
    turn: 'arrive', distanceMeters: 0, startsAt: travelled,
    instruction: `Arrive at ${destination.name}${inside ? ` (${inside})` : ''}`
  });
  return { totalDistanceMeters: travelled, walkingMinutes: Math.max(1, Math.round(travelled / WALK_METERS_PER_MIN)), steps, path };
}

/** Where a live position is along the route. */
export function progressOnRoute(route: CampusRoute, position: LatLng) {
  let best = { offRoute: Infinity, travelled: 0, point: position };
  let before = 0;
  for (let i = 0; i < route.path.length - 1; i++) {
    const hit = closestOnSegment(position, route.path[i], route.path[i + 1]);
    if (hit.distance < best.offRoute) {
      best = { offRoute: hit.distance, travelled: before + distanceMeters(route.path[i], hit.point), point: hit.point };
    }
    before += distanceMeters(route.path[i], route.path[i + 1]);
  }
  if (route.path.length < 2) best.offRoute = distanceMeters(position, route.path[0]);
  const next = route.steps.find(s => s.startsAt > best.travelled + 3) ?? route.steps[route.steps.length - 1];
  const remaining = Math.max(0, route.totalDistanceMeters - best.travelled);
  return {
    ...best, next, remaining,
    toNext: Math.max(0, next.startsAt - best.travelled),
    minutes: Math.max(1, Math.round(remaining / WALK_METERS_PER_MIN))
  };
}

export const formatDistance = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`);
