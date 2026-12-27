import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  BookOpen, Bus, Crosshair, DoorOpen, FlaskConical, GraduationCap, Info, Layers, LocateFixed,
  LucideIcon, Mic, Minus, Plus, Trees, Utensils, BedDouble
} from 'lucide-react';
import { CampusRoute, LatLng, LocationCategory, LocationItem } from '../../types/navigator';
import { CAMPUS_CENTER, GNIOT_BOUNDARY_COORDINATES } from '../../data/locations';
import { PATH_EDGES, PATH_NODES } from '../../data/paths';
import { groupByBuilding, positionOf } from '../../utils/places';
import { LivePosition } from '../../hooks/useGeolocation';

const PIN: Record<LocationCategory, { color: string; icon: LucideIcon }> = {
  'Campus Grounds': { color: '#3b7a3f', icon: Trees },
  'Entrances & Gates': { color: '#b3372b', icon: DoorOpen },
  'Academic & Classrooms': { color: '#2b52b0', icon: GraduationCap },
  'Specialized Labs': { color: '#0b7285', icon: FlaskConical },
  'Libraries & Study': { color: '#96590a', icon: BookOpen },
  Administration: { color: '#4b5a72', icon: Info },
  'Auditoriums & Halls': { color: '#7a3fa0', icon: Mic },
  'Student Life & Hostels': { color: '#b8480f', icon: BedDouble },
  'Transit & Connectivity': { color: '#1c6bb0', icon: Bus }
};

const iconMarkup = new Map<LucideIcon, string>();
function svgFor(Icon: LucideIcon): string {
  if (!iconMarkup.has(Icon)) {
    const box = document.createElement('div');
    const root = createRoot(box);
    flushSync(() => root.render(<Icon aria-hidden />));
    iconMarkup.set(Icon, box.innerHTML);
    root.unmount();
  }
  return iconMarkup.get(Icon)!;
}
Object.values(PIN).forEach(p => svgFor(p.icon));
svgFor(Utensils);

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

const OSM = {
  url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
};
const SATELLITE = {
  url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
  attribution: 'Imagery © Esri, Maxar, Earthstar Geographics'
};

interface Props {
  locations: LocationItem[];
  selected: LocationItem | null;
  onSelect: (loc: LocationItem) => void;
  route: CampusRoute | null;
  navigating: boolean;
  me: LivePosition | null;
  onLocate: () => void;
  isDark: boolean;
  /** Space covered by panels, so the map centres in the visible part. */
  inset: { left: number; bottom: number };
  visible: boolean;
}

export const CampusMap: React.FC<Props> = ({ locations, selected, onSelect, route, navigating, me, onLocate, isDark, inset, visible }) => {
  const boxRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tilesRef = useRef<L.TileLayer | null>(null);
  const pinsRef = useRef<L.LayerGroup | null>(null);
  const routeRef = useRef<L.LayerGroup | null>(null);
  const meRef = useRef<L.LayerGroup | null>(null);
  const [satellite, setSatellite] = useState(false);
  const [following, setFollowing] = useState(false);
  const insetRef = useRef(inset);
  insetRef.current = inset;
  const buildings = useMemo(() => groupByBuilding(locations), [locations]);

  const padded = () => ({
    paddingTopLeft: [insetRef.current.left + 40, 110] as L.PointTuple,
    paddingBottomRight: [70, insetRef.current.bottom + 40] as L.PointTuple
  });
  const moveTo = (point: LatLng, zoom: number) => mapRef.current?.fitBounds(L.latLngBounds([point, point]), { ...padded(), maxZoom: zoom });

  useEffect(() => {
    const map = L.map(boxRef.current!, { zoomControl: false, attributionControl: false, maxZoom: 20, minZoom: 13 }).setView(CAMPUS_CENTER, 17);
    L.control.attribution({ position: 'bottomright', prefix: false }).addTo(map);
    L.polygon(GNIOT_BOUNDARY_COORDINATES, { color: '#1b57c4', weight: 2, dashArray: '6 6', fillOpacity: 0.04, interactive: false }).addTo(map);
    // Simple roads under the map pictures: seen only where a picture is missing, such as offline.
    map.createPane('roads').style.zIndex = '150';
    L.polyline(PATH_EDGES.map(([a, b]) => [PATH_NODES[a], PATH_NODES[b]]), { pane: 'roads', renderer: L.canvas({ pane: 'roads' }), color: '#8b98ad', weight: 5, interactive: false }).addTo(map);
    routeRef.current = L.layerGroup().addTo(map);
    pinsRef.current = L.layerGroup().addTo(map);
    meRef.current = L.layerGroup().addTo(map);
    const showLabels = () => boxRef.current?.classList.toggle('zoomed-out', map.getZoom() < 17);
    map.on('zoomend', showLabels);
    map.on('dragstart', () => setFollowing(false));
    mapRef.current = map;
    map.fitBounds(L.latLngBounds(GNIOT_BOUNDARY_COORDINATES), padded());
    showLabels();
    const resize = new ResizeObserver(() => map.invalidateSize());
    resize.observe(boxRef.current!);
    return () => { resize.disconnect(); map.remove(); mapRef.current = null; };
  }, []);

  useEffect(() => {
    const map = mapRef.current!;
    const source = satellite ? SATELLITE : OSM;
    tilesRef.current?.remove();
    tilesRef.current = L.tileLayer(source.url, { attribution: source.attribution, maxNativeZoom: 19, maxZoom: 20, crossOrigin: true }).addTo(map);
    boxRef.current!.classList.toggle('dark-map-tiles', isDark && !satellite);
    boxRef.current!.classList.toggle('on-dark-tiles', isDark || satellite);
  }, [satellite, isDark]);

  // One pin per building; rooms are listed in the building's panel.
  useEffect(() => {
    const layer = pinsRef.current!;
    layer.clearLayers();
    for (const b of buildings) {
      const on = selected?.buildingId === b.id;
      const shown = on ? selected! : b.main;
      const at = positionOf(shown);
      if (!at) continue;
      const pin = PIN[shown.category];
      const icon = shown.id === 'canteen' ? Utensils : pin.icon;
      L.marker(at, {
        icon: L.divIcon({
          className: '', iconSize: [0, 0],
          html: `<div class="place-pin${on ? ' on' : ''}" style="--pin:${pin.color}"><i>${svgFor(icon)}</i><b>${escapeHtml(shown.name)}</b></div>`
        }),
        title: shown.name, alt: shown.name, zIndexOffset: on ? 1000 : 0
      }).on('click', () => onSelect(b.main)).addTo(layer);
    }
  }, [buildings, selected, onSelect]);

  useEffect(() => {
    const at = selected && positionOf(selected);
    if (at && !route) { setFollowing(false); moveTo(at, 18); }
  }, [selected, route]);

  useEffect(() => {
    const layer = routeRef.current!;
    layer.clearLayers();
    if (!route) return;
    L.polyline(route.path, { color: '#ffffff', weight: 11, opacity: 0.95, interactive: false }).addTo(layer);
    L.polyline(route.path, { color: '#1b73e8', weight: 6, interactive: false }).addTo(layer);
    L.circleMarker(route.path[0], { radius: 7, color: '#14213a', weight: 3, fillColor: '#fff', fillOpacity: 1, interactive: false }).addTo(layer);
    if (!navigating) mapRef.current!.fitBounds(L.latLngBounds(route.path), { ...padded(), maxZoom: 19 });
  }, [route]);

  useEffect(() => { if (navigating) setFollowing(true); }, [navigating]);

  useEffect(() => {
    const layer = meRef.current!;
    layer.clearLayers();
    if (!me) return;
    L.circle(me.point, { radius: me.accuracy, color: '#1b73e8', weight: 1, fillOpacity: 0.1, interactive: false }).addTo(layer);
    L.marker(me.point, { icon: L.divIcon({ className: 'me-dot', iconSize: [20, 20] }), interactive: false, zIndexOffset: 2000, title: 'You are here' }).addTo(layer);
    if (following) moveTo(me.point, 19);
  }, [me, following]);

  useEffect(() => { if (visible) mapRef.current?.invalidateSize(); }, [visible]);

  const control = 'flex size-11 items-center justify-center bg-surface text-ink hover:bg-sunken';
  return (
    <div className="relative isolate h-full w-full">
      <div ref={boxRef} className="z-0" />
      <div className={`absolute right-3 z-10 flex flex-col gap-2 md:top-4 ${navigating ? 'top-36' : 'top-20'}`}>
        <button onClick={() => { onLocate(); setFollowing(true); }} aria-label="Show my location" title="Show my location"
          className={`${control} rounded-xl shadow-md ${following && me ? 'text-brand' : ''}`}><LocateFixed className="size-5" /></button>
        <button onClick={() => setSatellite(!satellite)} aria-pressed={satellite} aria-label="Satellite view" title="Satellite view"
          className={`${control} rounded-xl shadow-md ${satellite ? 'text-brand' : ''}`}><Layers className="size-5" /></button>
        <button onClick={() => { setFollowing(false); mapRef.current?.fitBounds(L.latLngBounds(GNIOT_BOUNDARY_COORDINATES), padded()); }} aria-label="Show whole campus" title="Show whole campus"
          className={`${control} rounded-xl shadow-md`}><Crosshair className="size-5" /></button>
        <div className="hidden overflow-hidden rounded-xl shadow-md md:block">
          <button onClick={() => mapRef.current?.zoomIn()} aria-label="Zoom in" className={`${control} border-b border-line`}><Plus className="size-5" /></button>
          <button onClick={() => mapRef.current?.zoomOut()} aria-label="Zoom out" className={control}><Minus className="size-5" /></button>
        </div>
      </div>
    </div>
  );
};
