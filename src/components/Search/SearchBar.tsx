import React, { useState, useRef, useEffect } from 'react';
import { LocationItem } from '../../types/navigator';
import { performNaturalSearch } from '../../utils/searchEngine';
import { Search, X, Sparkles, Compass, MapPin, Building, ArrowRight } from 'lucide-react';

interface SearchBarProps {
  locations: LocationItem[];
  onSelectLocation: (location: LocationItem) => void;
  onOpenTourForLocation: (location: LocationItem) => void;
  selectedCategory: string;
  onSelectCategory: (category: string) => void;
  categories: string[];
}

const SAMPLE_QUERIES = [
  'Show me the library',
  'Where is the AI Computer Lab?',
  'Explore the auditorium',
  'Show me the entrance',
  'Find the PGDM building',
  'Hostel',
  'Canteen'
];

export const SearchBar: React.FC<SearchBarProps> = ({
  locations,
  onSelectLocation,
  onOpenTourForLocation,
  selectedCategory,
  onSelectCategory,
  categories
}) => {
  const [query, setQuery] = useState('');
  const [isFocused, setIsFocused] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Filter and search
  const filteredByCategory = selectedCategory === 'All'
    ? locations
    : locations.filter(l => l.category === selectedCategory);

  const searchResults = performNaturalSearch(query, filteredByCategory);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsFocused(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelect = (loc: LocationItem) => {
    onSelectLocation(loc);
    setIsFocused(false);
  };

  const handleLaunchTour = (e: React.MouseEvent, loc: LocationItem) => {
    e.stopPropagation();
    onOpenTourForLocation(loc);
    setIsFocused(false);
  };

  const handleChipClick = (chipQuery: string) => {
    setQuery(chipQuery);
    setIsFocused(true);
  };

  return (
    <div ref={containerRef} className="relative w-full max-w-xl mx-auto z-30">
      {/* Floating Pill Search Bar */}
      <div className={`relative flex items-center w-full bg-white dark:bg-slate-900 rounded-2xl shadow-xl border transition-all duration-200 ${
        isFocused 
          ? 'border-indigo-500 shadow-indigo-500/10 ring-2 ring-indigo-500/20' 
          : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
      }`}>
        {/* Search Icon */}
        <div className="pl-4 pr-2 text-indigo-600 dark:text-indigo-400">
          <Search className="w-5 h-5" />
        </div>

        {/* Input */}
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => setIsFocused(true)}
          placeholder="Search GNIOT campus or ask (e.g. 'Show me the library')..."
          className="w-full py-3 pr-3 bg-transparent text-sm font-medium text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none"
        />

        {/* Clear Button */}
        {query && (
          <button
            onClick={() => setQuery('')}
            className="p-1.5 mr-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Suggested Natural Language Query Chips (shown when input is focused or query is empty) */}
      {isFocused && (
        <div className="mt-2 flex items-center space-x-1.5 overflow-x-auto pb-1 scrollbar-none text-xs">
          <span className="text-[11px] text-slate-400 flex items-center space-x-1 pl-1 flex-shrink-0">
            <Sparkles className="w-3 h-3 text-amber-500" />
            <span>Try:</span>
          </span>
          {SAMPLE_QUERIES.map((sample, idx) => (
            <button
              key={idx}
              onMouseDown={() => handleChipClick(sample)}
              className="px-2.5 py-1 bg-white/90 dark:bg-slate-800/90 hover:bg-indigo-50 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-300 border border-slate-200 dark:border-slate-700 rounded-full whitespace-nowrap shadow-sm text-[11px] transition-colors flex-shrink-0"
            >
              {sample}
            </button>
          ))}
        </div>
      )}

      {/* Autocomplete / Results Dropdown */}
      {isFocused && (
        <div className="absolute top-full left-0 right-0 mt-2 max-h-80 overflow-y-auto bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 p-2 z-40">
          {searchResults.length === 0 ? (
            <div className="py-6 text-center text-slate-400">
              <MapPin className="w-8 h-8 mx-auto mb-2 opacity-40" />
              <p className="text-xs font-medium">No campus destinations found matching &quot;{query}&quot;</p>
              <p className="text-[11px] text-slate-500 mt-1">Try keywords like &apos;library&apos;, &apos;lab&apos;, &apos;pgdm&apos;, or &apos;entrance&apos;</p>
            </div>
          ) : (
            <div className="space-y-1">
              <div className="px-2 py-1 text-[10px] font-semibold text-slate-400 uppercase tracking-wider flex justify-between">
                <span>Campus Destinations ({searchResults.length})</span>
                {query && <span className="text-indigo-500">Natural Match Active</span>}
              </div>

              {searchResults.slice(0, 8).map(({ location: loc, matchedReason }) => (
                <div
                  key={loc.id}
                  onClick={() => handleSelect(loc)}
                  className="flex items-center justify-between p-2.5 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/70 cursor-pointer transition-colors group"
                >
                  <div className="flex items-start space-x-3 min-w-0 pr-2">
                    <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center flex-shrink-0 mt-0.5 group-hover:scale-105 transition-transform">
                      {loc.virtualTourAvailable ? (
                        <Compass className="w-4 h-4" />
                      ) : (
                        <Building className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center space-x-2">
                        <span className="text-sm font-semibold text-slate-800 dark:text-slate-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors truncate">
                          {loc.name}
                        </span>
                        {loc.virtualTourAvailable && (
                          <span className="px-1.5 py-0.5 text-[9px] font-bold bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 rounded border border-indigo-200 dark:border-indigo-800">
                            Tour Scene
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center space-x-1 truncate mt-0.5">
                        <span>{loc.buildingName}</span>
                        {loc.floor && <span>• {loc.floor}</span>}
                        {loc.roomNumber && <span>({loc.roomNumber})</span>}
                      </div>
                      {matchedReason && query && (
                        <div className="text-[10px] text-amber-600 dark:text-amber-400 font-medium mt-0.5">
                          💡 {matchedReason}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center space-x-1.5 flex-shrink-0">
                    {loc.virtualTourAvailable && (
                      <button
                        onClick={(e) => handleLaunchTour(e, loc)}
                        className="px-2.5 py-1 text-[11px] font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg shadow-sm transition-colors flex items-center space-x-1"
                        title="Launch Virtual Tour for this scene"
                      >
                        <Compass className="w-3 h-3" />
                        <span className="hidden sm:inline">Tour</span>
                      </button>
                    )}
                    <div className="p-1.5 text-slate-400 group-hover:text-indigo-600 transition-colors">
                      <ArrowRight className="w-4 h-4" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
