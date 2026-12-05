import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { LocationItem, CampusRoute, ViewMode } from '../../types/navigator';
import { CAMPUS_CENTER, GNIOT_BOUNDARY_COORDINATES } from '../../data/locations';
import { Layers, Compass, Crosshair, Navigation2 } from 'lucide-react';

interface CampusMapProps {
  locations: LocationItem[];
  selectedLocation: LocationItem | null;
  onSelectLocation: (location: LocationItem) => void;
  activeRoute: CampusRoute | null;
  isDarkMode: boolean;
  viewMode: ViewMode;
}

type MapLayerType = 'streets' | 'satellite' | 'dark';

export const CampusMap: React.FC<CampusMapProps> = ({
  locations,
  selectedLocation,
  onSelectLocation,
  activeRoute,
  isDarkMode,
  viewMode
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersRef = useRef<Record<string, L.Marker>>({});
  const routeLayerRef = useRef<L.Polyline | null>(null);
  const routeStartMarkerRef = useRef<L.Marker | null>(null);
  const routeEndMarkerRef = useRef<L.Marker | null>(null);
  const boundaryLayerRef = useRef<L.Polygon | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const [currentLayer, setCurrentLayer] = useState<MapLayerType>(isDarkMode ? 'dark' : 'streets');
  const [showLayerMenu, setShowLayerMenu] = useState(false);

  // Sync layer with dark mode if user hasn't explicitly picked satellite
  useEffect(() => {
    if (currentLayer !== 'satellite') {
      setCurrentLayer(isDarkMode ? 'dark' : 'streets');
    }
  }, [isDarkMode]);

  // Tile layer URL definitions (100% Free & Open - No API keys or watermarks)
  const TILE_URLS: Record<MapLayerType, { url: string; attribution: string; maxZoom: number }> = {
    streets: {
      url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19
    },
    satellite: {
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      attribution: '&copy; Esri &copy; Maxar, Earthstar Geographics',
      maxZoom: 19
    },
    dark: {
      url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19
    }
  };

  // Helper to get marker color by category
  const getCategoryColor = (category: string): string => {
    switch (category) {
      case 'Campus Grounds': return '#0284c7';
      case 'Entrances & Gates': return '#dc2626';
      case 'Academic & Classrooms': return '#4f46e5';
      case 'Specialized Labs': return '#0891b2';
      case 'Libraries & Study': return '#d97706';
      case 'Administration': return '#059669';
      case 'Auditoriums & Halls': return '#7c3aed';
      case 'Student Life & Hostels': return '#ea580c';
      case 'Transit & Connectivity': return '#2563eb';
      default: return '#64748b';
    }
  };

  // Helper to get clean facility icon (replaces generic text)
  const getCategoryIcon = (loc: LocationItem): string => {
    const id = loc.id.toLowerCase();
    const cat = loc.category;
    if (id.includes('canteen')) return '🍽️';
    if (id.includes('metro')) return '🚇';
    if (id.includes('library') || id.includes('reading')) return '📚';
    if (id.includes('ai-') || id.includes('computer')) return '💻';
    if (id.includes('podcast')) return '🎙️';
    if (id.includes('chemistry')) return '🧪';
    if (id.includes('gate') || id.includes('entrance') || id.includes('exit')) return '🚪';
    if (id.includes('court')) return '⚖️';
    if (id.includes('seminar')) return '🎤';
    if (id.includes('music')) return '🎵';
    if (id.includes('hostel')) return '🏠';
    if (id.includes('reception') || id.includes('board') || id.includes('outreach')) return '🏢';
    if (cat === 'Academic & Classrooms') return '🎓';
    if (cat === 'Campus Grounds') return '🌳';
    return '📍';
  };

  // Create custom HTML icon for Leaflet marker (Clean Google Maps pin style)
  const createMarkerIcon = (loc: LocationItem, isSelected: boolean) => {
    const color = getCategoryColor(loc.category);

    return L.divIcon({
      className: 'custom-map-marker',
      html: `
        <div style="position: relative; cursor: pointer; transform: translate(-50%, -100%); transition: all 0.25s ease;">
          ${isSelected ? `
            <div style="position: absolute; top: -8px; left: -8px; width: 44px; height: 44px; border-radius: 50%; background: ${color}33; animation: ping 1.5s cubic-bezier(0, 0, 0.2, 1) infinite;"></div>
          ` : ''}
          <div style="
            width: ${isSelected ? '34px' : '28px'};
            height: ${isSelected ? '34px' : '28px'};
            border-radius: 50% 50% 50% 0;
            background: ${isSelected ? color : '#ffffff'};
            border: 2px solid ${color};
            box-shadow: 0 4px 12px rgba(0,0,0,0.25);
            transform: rotate(-45deg);
            display: flex;
            align-items: center;
            justify-content: center;
            transition: transform 0.2s ease, width 0.2s, height 0.2s;
          ">
            <div style="
              transform: rotate(45deg);
              font-size: ${isSelected ? '14px' : '12px'};
              display: flex;
              align-items: center;
              justify-content: center;
            ">
              ${getCategoryIcon(loc)}
            </div>
          </div>
          ${isSelected ? `
            <div style="
              position: absolute;
              bottom: 40px;
              left: 50%;
              transform: translateX(-50%);
              background: #0f172a;
              color: #ffffff;
              padding: 4px 8px;
              border-radius: 6px;
              font-size: 11px;
              font-weight: 600;
              white-space: nowrap;
              box-shadow: 0 4px 10px rgba(0,0,0,0.3);
              border: 1px solid ${color};
              pointer-events: none;
            ">
              ${loc.name}
            </div>
          ` : ''}
        </div>
      `,
      iconSize: [30, 30],
      iconAnchor: [15, 30]
    });
  };

  // Initialize Map
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: CAMPUS_CENTER,
      zoom: 17,
      zoomControl: false,
      attributionControl: false
    });

    L.control.attribution({ position: 'bottomright' }).addTo(map);

    // Initial tile layer
    const config = TILE_URLS[currentLayer];
    const tileLayer = L.tileLayer(config.url, {
      attribution: config.attribution,
      maxZoom: config.maxZoom
    }).addTo(map);
    tileLayerRef.current = tileLayer;

    if (mapContainerRef.current) {
      if (currentLayer === 'dark') {
        mapContainerRef.current.classList.add('dark-map-tiles');
      } else {
        mapContainerRef.current.classList.remove('dark-map-tiles');
      }
    }

    // GNIOT Campus Boundary Polygon
    const boundary = L.polygon(GNIOT_BOUNDARY_COORDINATES, {
      color: '#4f46e5',
      weight: 2.5,
      dashArray: '6, 6',
      fillColor: '#4f46e5',
      fillOpacity: 0.08
    }).addTo(map);
    boundary.bindTooltip('GNIOT Campus Perimeter (Plot No. 7, KP-II)', {
      permanent: false,
      direction: 'center',
      className: 'boundary-tooltip'
    });
    boundaryLayerRef.current = boundary;

    mapInstanceRef.current = map;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  // Update Tile Layer when currentLayer changes
  useEffect(() => {
    if (!mapInstanceRef.current || !tileLayerRef.current) return;
    const config = TILE_URLS[currentLayer];
    tileLayerRef.current.setUrl(config.url);

    // Toggle dark class on map container for clean dark mode filter without any API key
    if (mapContainerRef.current) {
      if (currentLayer === 'dark') {
        mapContainerRef.current.classList.add('dark-map-tiles');
      } else {
        mapContainerRef.current.classList.remove('dark-map-tiles');
      }
    }
  }, [currentLayer]);

  // Update Markers
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    // Clear previous markers
    Object.values(markersRef.current).forEach(m => m.remove());
    markersRef.current = {};

    locations.forEach(loc => {
      if (!loc.coordinates) return;
      const isSelected = selectedLocation?.id === loc.id;
      const icon = createMarkerIcon(loc, isSelected);

      const marker = L.marker([loc.coordinates.lat, loc.coordinates.lng], { icon })
        .addTo(map)
        .on('click', () => onSelectLocation(loc));

      marker.bindTooltip(
        `<div style="font-weight: 600; font-size: 12px;">${loc.name}</div>
         <div style="font-size: 10px; color: #64748b;">${loc.buildingName} ${loc.floor ? '• ' + loc.floor : ''}</div>
         ${loc.virtualTourAvailable ? '<div style="font-size: 10px; color: #4f46e5; font-weight: 600; margin-top: 2px;">🎥 Virtual Tour Available</div>' : ''}`,
        { direction: 'top', offset: [0, -25], opacity: 0.95 }
      );

      markersRef.current[loc.id] = marker;
    });
  }, [locations, selectedLocation]);

  // Focus on Selected Location (with visibility guard to prevent NaN loop on hidden container)
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !selectedLocation || !selectedLocation.coordinates) return;

    const container = map.getContainer();
    const isVisible = container && container.offsetWidth > 20 && container.offsetHeight > 20;

    if (!isVisible) {
      // Map is currently hidden (e.g. user is in tour mode).
      // Safely set center without running Leaflet's requestAnimationFrame animation loop.
      map.setView([selectedLocation.coordinates.lat, selectedLocation.coordinates.lng], 18);
      return;
    }

    try {
      map.flyTo([selectedLocation.coordinates.lat, selectedLocation.coordinates.lng], 18, {
        duration: 0.8,
        easeLinearity: 0.25
      });
    } catch (e) {
      map.setView([selectedLocation.coordinates.lat, selectedLocation.coordinates.lng], 18);
    }
  }, [selectedLocation]);

  // Render Active Navigation Route
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    // Remove existing route elements
    if (routeLayerRef.current) {
      routeLayerRef.current.remove();
      routeLayerRef.current = null;
    }
    if (routeStartMarkerRef.current) {
      routeStartMarkerRef.current.remove();
      routeStartMarkerRef.current = null;
    }
    if (routeEndMarkerRef.current) {
      routeEndMarkerRef.current.remove();
      routeEndMarkerRef.current = null;
    }

    if (!activeRoute) return;

    // Polyline for route
    const polyline = L.polyline(activeRoute.pathCoordinates, {
      color: '#2563eb',
      weight: 5,
      opacity: 0.85,
      dashArray: '8, 8',
      lineCap: 'round',
      lineJoin: 'round'
    }).addTo(map);

    routeLayerRef.current = polyline;

    // Zoom to fit route if visible
    const container = map.getContainer();
    if (container && container.offsetWidth > 20 && container.offsetHeight > 20) {
      map.fitBounds(polyline.getBounds(), { padding: [50, 50], maxZoom: 19 });
    }
  }, [activeRoute]);

  // Handle Resize and Visibility Changes when viewMode changes
  useEffect(() => {
    if (viewMode !== 'tour' && mapInstanceRef.current) {
      const timer = setTimeout(() => {
        const map = mapInstanceRef.current;
        if (map) {
          map.invalidateSize();
          if (selectedLocation?.coordinates) {
            map.setView([selectedLocation.coordinates.lat, selectedLocation.coordinates.lng], 18);
          }
        }
      }, 200);
      return () => clearTimeout(timer);
    }
  }, [viewMode, selectedLocation]);

  const handleResetView = () => {
    mapInstanceRef.current?.flyTo(CAMPUS_CENTER, 17, { duration: 0.6 });
  };

  return (
    <div className="relative w-full h-full overflow-hidden">
      {/* Map Element */}
      <div ref={mapContainerRef} className="w-full h-full z-0" />

      {/* Map Control Buttons (Floating) */}
      <div className="absolute bottom-6 right-4 flex flex-col space-y-2 z-10">
        {/* Layer Selector */}
        <div className="relative">
          <button
            onClick={() => setShowLayerMenu(!showLayerMenu)}
            className="p-2.5 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 rounded-xl shadow-lg hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 transition-all flex items-center justify-center"
            title="Change Map Style"
          >
            <Layers className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
          </button>

          {showLayerMenu && (
            <div className="absolute right-12 bottom-0 w-36 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl p-1.5 flex flex-col space-y-1 z-20">
              <button
                onClick={() => { setCurrentLayer('streets'); setShowLayerMenu(false); }}
                className={`px-3 py-1.5 text-xs font-medium text-left rounded-lg transition-colors ${
                  currentLayer === 'streets' 
                    ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 font-semibold' 
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                🗺️ Standard Map
              </button>
              <button
                onClick={() => { setCurrentLayer('satellite'); setShowLayerMenu(false); }}
                className={`px-3 py-1.5 text-xs font-medium text-left rounded-lg transition-colors ${
                  currentLayer === 'satellite' 
                    ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 font-semibold' 
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                🛰️ Satellite View
              </button>
              <button
                onClick={() => { setCurrentLayer('dark'); setShowLayerMenu(false); }}
                className={`px-3 py-1.5 text-xs font-medium text-left rounded-lg transition-colors ${
                  currentLayer === 'dark' 
                    ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 font-semibold' 
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                🌙 Night Map
              </button>
            </div>
          )}
        </div>

        {/* Reset / Center Campus */}
        <button
          onClick={handleResetView}
          className="p-2.5 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 rounded-xl shadow-lg hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 transition-all flex items-center justify-center"
          title="Center on GNIOT Campus"
        >
          <Crosshair className="w-5 h-5 text-slate-600 dark:text-slate-300" />
        </button>

        {/* Zoom Controls */}
        <div className="flex flex-col rounded-xl overflow-hidden shadow-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <button
            onClick={() => mapInstanceRef.current?.zoomIn()}
            className="p-2 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors border-b border-slate-200 dark:border-slate-800 font-bold text-sm"
            title="Zoom In"
          >
            +
          </button>
          <button
            onClick={() => mapInstanceRef.current?.zoomOut()}
            className="p-2 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors font-bold text-sm"
            title="Zoom Out"
          >
            -
          </button>
        </div>
      </div>

      {/* Floating Active Route Banner */}
      {activeRoute && (
        <div className="absolute top-4 left-1/2 transform -translate-x-1/2 z-10 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md px-4 py-2 rounded-2xl shadow-xl border border-indigo-500/30 flex items-center space-x-3 text-xs">
          <div className="w-6 h-6 rounded-full bg-blue-600 text-white flex items-center justify-center">
            <Navigation2 className="w-3.5 h-3.5" />
          </div>
          <div>
            <div className="font-semibold text-slate-800 dark:text-slate-100">
              Walking Route: {activeRoute.from.name} ➔ {activeRoute.to.name}
            </div>
            <div className="text-slate-500 dark:text-slate-400">
              {activeRoute.totalDistanceMeters} meters • ~{activeRoute.walkingMinutes} min walk
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
