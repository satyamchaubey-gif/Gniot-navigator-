import React from 'react';
import { LocationItem } from '../../types/navigator';
import { 
  Compass, 
  MapPin, 
  CheckCircle2, 
  Layers, 
  Building2, 
  Sparkles,
  ChevronRight,
  Navigation2
} from 'lucide-react';

interface LocationDirectoryProps {
  locations: LocationItem[];
  selectedLocation: LocationItem | null;
  onSelectLocation: (location: LocationItem) => void;
  onOpenTourForLocation: (location: LocationItem) => void;
  onStartDirections: (location: LocationItem) => void;
  selectedCategory: string;
  onSelectCategory: (category: string) => void;
  categories: string[];
  tourOnlyFilter: boolean;
  onToggleTourOnlyFilter: () => void;
}

export const LocationDirectory: React.FC<LocationDirectoryProps> = ({
  locations,
  selectedLocation,
  onSelectLocation,
  onOpenTourForLocation,
  onStartDirections,
  selectedCategory,
  onSelectCategory,
  categories,
  tourOnlyFilter,
  onToggleTourOnlyFilter
}) => {
  // Filter list
  const filtered = locations.filter(loc => {
    const matchesCat = selectedCategory === 'All' || loc.category === selectedCategory;
    const matchesTour = !tourOnlyFilter || loc.virtualTourAvailable;
    return matchesCat && matchesTour;
  });

  const tourCount = locations.filter(l => l.virtualTourAvailable).length;

  return (
    <div className="flex flex-col h-full bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 select-none overflow-hidden">
      {/* Directory Header */}
      <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/80">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center space-x-2">
            <div className="w-7 h-7 rounded-lg bg-indigo-600/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <Building2 className="w-4 h-4" />
            </div>
            <h2 className="text-sm font-bold tracking-tight">Campus Directory</h2>
          </div>
          <span className="text-[11px] font-semibold px-2 py-0.5 bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800 rounded-full">
            {filtered.length} Locations
          </span>
        </div>

        {/* 360° Only Filter Toggle */}
        <div className="flex items-center justify-between pt-1">
          <label className="flex items-center space-x-2 cursor-pointer text-xs text-slate-600 dark:text-slate-300">
            <input
              type="checkbox"
              checked={tourOnlyFilter}
              onChange={onToggleTourOnlyFilter}
              className="w-3.5 h-3.5 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500"
            />
            <span className="font-medium flex items-center space-x-1">
              <Compass className="w-3.5 h-3.5 text-indigo-500" />
              <span>Virtual Tour Available ({tourCount})</span>
            </span>
          </label>
        </div>
      </div>

      {/* Category Pills (Horizontal Scroll) */}
      <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 overflow-x-auto scrollbar-none flex space-x-1.5 flex-shrink-0 bg-white dark:bg-slate-900">
        {categories.map(cat => (
          <button
            key={cat}
            onClick={() => onSelectCategory(cat)}
            className={`px-2.5 py-1 text-[11px] rounded-lg whitespace-nowrap font-medium transition-colors ${
              selectedCategory === cat
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Location Cards List */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2.5 scrollbar-thin">
        {filtered.length === 0 ? (
          <div className="py-12 text-center text-slate-400">
            <Layers className="w-8 h-8 mx-auto mb-2 opacity-40" />
            <p className="text-xs font-semibold">No campus locations match this filter</p>
            <button
              onClick={() => { onSelectCategory('All'); if (tourOnlyFilter) onToggleTourOnlyFilter(); }}
              className="mt-2 text-xs text-indigo-600 dark:text-indigo-400 hover:underline font-medium"
            >
              Reset all filters
            </button>
          </div>
        ) : (
          filtered.map(loc => {
            const isSelected = selectedLocation?.id === loc.id;
            return (
              <div
                key={loc.id}
                onClick={() => onSelectLocation(loc)}
                className={`group relative p-3 rounded-2xl border transition-all duration-200 cursor-pointer ${
                  isSelected
                    ? 'bg-indigo-50/70 dark:bg-indigo-950/40 border-indigo-500 shadow-md ring-1 ring-indigo-500/30'
                    : 'bg-white dark:bg-slate-800/40 border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-sm'
                }`}
              >
                <div className="flex items-start justify-between">
                  <div className="min-w-0 flex-1 pr-2">
                    <div className="flex items-center space-x-1.5 flex-wrap">
                      <span className="text-xs font-bold text-slate-900 dark:text-slate-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                        {loc.name}
                      </span>
                      {loc.verificationStatus === 'verified' && (
                        <span className="inline-flex items-center text-[10px] text-emerald-600 dark:text-emerald-400 font-medium" title="Verified Campus Coordinates">
                          <CheckCircle2 className="w-3 h-3 mr-0.5" />
                        </span>
                      )}
                    </div>
                    
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                      {loc.buildingName} {loc.floor ? `• ${loc.floor}` : ''}
                    </div>

                    <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1 line-clamp-2 leading-relaxed">
                      {loc.description}
                    </p>
                  </div>

                  {/* Tour Scene Badge */}
                  {loc.virtualTourAvailable && (
                    <div className="flex-shrink-0 flex items-center justify-center w-7 h-7 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800">
                      <Compass className="w-4 h-4" />
                    </div>
                  )}
                </div>

                {/* In-Tour Scene Path (if available) */}
                {loc.tourNavigationPath && (
                  <div className="mt-2 text-[10px] text-slate-500 dark:text-slate-400 font-mono bg-slate-100 dark:bg-slate-900/80 px-2 py-1 rounded-md flex items-center space-x-1 truncate">
                    <Sparkles className="w-3 h-3 text-amber-500 flex-shrink-0" />
                    <span className="truncate">Scene: {loc.tourNavigationPath}</span>
                  </div>
                )}

                {/* Quick Action Buttons */}
                <div className="mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-[11px]">
                  <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                    {loc.category}
                  </span>

                  <div className="flex items-center space-x-1.5">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onStartDirections(loc);
                      }}
                      className="p-1 px-2 text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50 rounded-md transition-colors flex items-center space-x-1"
                      title="Get walking directions"
                    >
                      <Navigation2 className="w-3 h-3 text-blue-500" />
                      <span>Route</span>
                    </button>

                    {loc.virtualTourAvailable && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenTourForLocation(loc);
                        }}
                        className="p-1 px-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-md font-semibold transition-colors flex items-center space-x-1 shadow-sm"
                        title="Open 360° Tour Scene"
                      >
                        <Compass className="w-3 h-3" />
                        <span>Tour</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
