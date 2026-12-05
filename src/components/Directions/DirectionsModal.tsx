import React, { useState } from 'react';
import { LocationItem, CampusRoute } from '../../types/navigator';
import { generateCampusRoute } from '../../utils/navigationRouter';
import { 
  X, 
  Navigation2, 
  ArrowUpDown, 
  Clock, 
  Footprints, 
  MapPin, 
  CheckCircle2 
} from 'lucide-react';

interface DirectionsModalProps {
  locations: LocationItem[];
  destination: LocationItem;
  onClose: () => void;
  onApplyRoute: (route: CampusRoute) => void;
  onClearRoute: () => void;
}

export const DirectionsModal: React.FC<DirectionsModalProps> = ({
  locations,
  destination,
  onClose,
  onApplyRoute,
  onClearRoute
}) => {
  // Default start to Main Entrance Gate
  const defaultStart = locations.find(l => l.id === 'entrance-gate') || locations[0];
  const [startLocId, setStartLocId] = useState<string>(defaultStart.id);
  const [destLocId, setDestLocId] = useState<string>(destination.id);

  const startLoc = locations.find(l => l.id === startLocId) || defaultStart;
  const destLoc = locations.find(l => l.id === destLocId) || destination;

  const currentRoute = generateCampusRoute(startLoc, destLoc);

  const handleSwap = () => {
    const temp = startLocId;
    setStartLocId(destLocId);
    setDestLocId(temp);
  };

  const handleStartRouting = () => {
    if (currentRoute) {
      onApplyRoute(currentRoute);
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-fade-in">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 p-5 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center space-x-2">
            <div className="w-8 h-8 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-md">
              <Navigation2 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Campus Navigation & Directions
              </h3>
              <p className="text-[11px] text-slate-500">Pedestrian walking routes across GNIOT</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Start / Destination Inputs */}
        <div className="my-4 space-y-2 relative">
          {/* Start Point */}
          <div>
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              Start Location
            </label>
            <div className="flex items-center space-x-2 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2">
              <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 flex-shrink-0" />
              <select
                value={startLocId}
                onChange={(e) => setStartLocId(e.target.value)}
                className="w-full bg-transparent text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none"
              >
                {locations.map(loc => (
                  <option key={loc.id} value={loc.id} className="dark:bg-slate-900">
                    {loc.name} ({loc.buildingName})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Swap Button */}
          <div className="flex justify-end pr-2">
            <button
              onClick={handleSwap}
              className="p-1 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors text-xs flex items-center space-x-1 px-2"
              title="Swap Start & Destination"
            >
              <ArrowUpDown className="w-3 h-3" />
              <span className="text-[10px]">Swap</span>
            </button>
          </div>

          {/* Destination Point */}
          <div>
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              Destination
            </label>
            <div className="flex items-center space-x-2 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2">
              <div className="w-2.5 h-2.5 rounded-full bg-red-500 flex-shrink-0" />
              <select
                value={destLocId}
                onChange={(e) => setDestLocId(e.target.value)}
                className="w-full bg-transparent text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none"
              >
                {locations.map(loc => (
                  <option key={loc.id} value={loc.id} className="dark:bg-slate-900">
                    {loc.name} ({loc.buildingName})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Route Summary */}
        {currentRoute && (
          <div className="mb-4 p-3 bg-blue-50/60 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-800/60 rounded-2xl flex items-center justify-around text-center">
            <div className="flex items-center space-x-2">
              <Footprints className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              <div className="text-left">
                <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  {currentRoute.totalDistanceMeters} meters
                </div>
                <div className="text-[10px] text-slate-500">Walking Distance</div>
              </div>
            </div>

            <div className="h-8 w-px bg-blue-200 dark:bg-blue-800" />

            <div className="flex items-center space-x-2">
              <Clock className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
              <div className="text-left">
                <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  ~{currentRoute.walkingMinutes} min
                </div>
                <div className="text-[10px] text-slate-500">Estimated Pace</div>
              </div>
            </div>
          </div>
        )}

        {/* Turn-by-Turn Steps */}
        {currentRoute && (
          <div className="max-h-48 overflow-y-auto space-y-2 pr-1 mb-4 scrollbar-thin">
            <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              Step-by-Step Navigation
            </div>
            {currentRoute.steps.map((step, idx) => (
              <div key={idx} className="flex items-start space-x-2 text-xs">
                <div className="w-5 h-5 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-[10px] flex items-center justify-center flex-shrink-0 mt-0.5">
                  {idx + 1}
                </div>
                <div className="flex-1 text-slate-700 dark:text-slate-300 leading-snug">
                  {step.instruction}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Actions */}
        <div className="flex items-center space-x-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <button
            onClick={onClearRoute}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 transition-colors"
          >
            Clear Route
          </button>
          <button
            onClick={handleStartRouting}
            className="flex-1 py-2 px-4 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold shadow-md transition-colors flex items-center justify-center space-x-1.5"
          >
            <Navigation2 className="w-3.5 h-3.5" />
            <span>Show Route on Map</span>
          </button>
        </div>
      </div>
    </div>
  );
};
