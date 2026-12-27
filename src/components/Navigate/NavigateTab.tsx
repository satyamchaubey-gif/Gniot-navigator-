import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CampusRoute, LatLng, LocationItem } from '../../types/navigator';
import { CampusMap } from '../Map/CampusMap';
import { LiveGuidance, ME, NavigatePanel } from './NavigatePanel';
import { useGeolocation } from '../../hooks/useGeolocation';
import { buildRoute, distanceMeters, progressOnRoute } from '../../utils/navigationRouter';
import { positionOf } from '../../utils/places';
import { CAMPUS_CENTER } from '../../data/locations';

const NEARBY_METERS = 1200;
const OFF_ROUTE_METERS = 35;
const ARRIVED_METERS = 15;

interface Props {
  locations: LocationItem[];
  isDark: boolean;
  visible: boolean;
  /** Set by the Connect tab to ask for directions to a place. */
  request: { placeId: string; room?: string; at: number } | null;
  onEdit: (loc: LocationItem) => void;
}

export const NavigateTab: React.FC<Props> = ({ locations, isDark, visible, request, onEdit }) => {
  const [selectedId, setSelectedId] = useState<string | null>(() => new URLSearchParams(window.location.search).get('place'));
  const [directions, setDirections] = useState<{ fromId: string; toId: string } | null>(null);
  const [navigating, setNavigating] = useState(false);
  const [arrived, setArrived] = useState(false);
  const [open, setOpen] = useState(() => window.innerWidth >= 768 || !!selectedId);
  const [origin, setOrigin] = useState<LatLng | null>(null);
  const [wantsMe, setWantsMe] = useState(false);
  const geo = useGeolocation();
  const isDesktop = useIsDesktop();

  const selected = locations.find(l => l.id === selectedId) ?? null;
  const destination = useMemo(() => {
    const place = locations.find(l => l.id === directions?.toId);
    if (!place) return null;
    // Going to see a teacher: arrive at their room, not just the building.
    return request?.room && request.placeId === place.id ? { ...place, floor: null, roomNumber: request.room } : place;
  }, [locations, directions?.toId, request]);
  const fromMe = directions?.fromId === ME;
  const farAway = !!geo.position && distanceMeters(geo.position.point, CAMPUS_CENTER) > NEARBY_METERS;

  const select = useCallback((loc: LocationItem | null) => { setSelectedId(loc?.id ?? null); setDirections(null); if (loc) setOpen(true); }, []);
  const openDirections = useCallback((d: { fromId: string; toId: string } | null) => {
    setDirections(d);
    setOrigin(null);
    if (!d) return;
    setSelectedId(d.toId);
    setOpen(true);
    if (d.fromId === ME) geo.start();
  }, [geo.start]);

  useEffect(() => { if (request) { setNavigating(false); openDirections({ fromId: ME, toId: request.placeId }); } }, [request]);

  // Fix the route's start when a position first arrives, then only move it when the walker leaves the route.
  useEffect(() => {
    if (fromMe && geo.position && !origin && !farAway) setOrigin(geo.position.point);
  }, [fromMe, geo.position, origin, farAway]);

  const route = useMemo<CampusRoute | null>(() => {
    if (!directions || !destination || directions.fromId === directions.toId) return null;
    const to = positionOf(destination);
    const start = locations.find(l => l.id === directions.fromId);
    const from = fromMe ? origin : start && positionOf(start);
    return from && to ? buildRoute(from, to, destination) : null;
  }, [directions, destination, origin, fromMe, locations]);

  const progress = route && geo.position ? progressOnRoute(route, geo.position.point) : null;

  useEffect(() => {
    if (!navigating || !progress || !geo.position || arrived) return;
    if (progress.remaining < ARRIVED_METERS && progress.offRoute < OFF_ROUTE_METERS) setArrived(true);
    else if (progress.offRoute > Math.max(OFF_ROUTE_METERS, geo.position.accuracy)) setOrigin(geo.position.point);
  }, [geo.position, navigating]);

  let problem: string | null = null;
  if (directions && !route) {
    if (directions.fromId === directions.toId) problem = 'Start and destination are the same place.';
    else if (fromMe && farAway) problem = 'You are not near campus yet. Choose a gate as the starting place to see the walk inside campus.';
    else if (fromMe) problem = geo.error ?? 'Finding your location…';
    else problem = 'No position is saved for one of these places.';
  }
  const farLink = fromMe && farAway && destination && positionOf(destination);

  return (
    <div className="relative h-full overflow-hidden">
      <CampusMap locations={locations} selected={selected} onSelect={select} route={route} navigating={navigating} me={geo.position}
        onLocate={() => { setWantsMe(true); geo.start(); }} isDark={isDark} visible={visible}
        inset={isDesktop ? { left: navigating ? 0 : 400, bottom: 0 } : { left: 0, bottom: navigating ? 90 : open ? window.innerHeight * 0.5 : 56 }} />
      {navigating && progress && destination ? (
        <LiveGuidance progress={progress} destination={destination} arrived={arrived} note={geo.error}
          onEnd={() => { setNavigating(false); setArrived(false); openDirections(null); geo.stop(); }} />
      ) : (
        <NavigatePanel locations={locations} selected={selected} onSelect={select} directions={directions} onDirections={openDirections}
          route={route} routeProblem={problem} onStart={() => { setArrived(false); setNavigating(true); }} onEdit={onEdit} open={open} onOpenChange={setOpen} />
      )}
      {farLink && (
        <a className="btn absolute left-3 top-3 z-30 shadow-lg md:left-104 md:top-4" target="_blank" rel="noopener noreferrer"
          href={`https://www.google.com/maps/dir/?api=1&destination=${farLink[0]},${farLink[1]}`}>Get to campus with Google Maps</a>
      )}
      {wantsMe && !directions && geo.error && (
        <p role="status" className="absolute left-3 right-16 top-20 z-20 rounded-xl bg-surface p-3 text-sm shadow-lg md:left-104 md:right-auto md:top-4 md:max-w-xs">{geo.error}</p>
      )}
    </div>
  );
};

function useIsDesktop() {
  const [is, setIs] = useState(() => window.matchMedia('(min-width: 768px)').matches);
  useEffect(() => {
    const m = window.matchMedia('(min-width: 768px)');
    const update = () => setIs(m.matches);
    m.addEventListener('change', update);
    return () => m.removeEventListener('change', update);
  }, []);
  return is;
}
