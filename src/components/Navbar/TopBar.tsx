import React from 'react';
import { ViewMode } from '../../types/navigator';
import { OFFICIAL_TOUR_URL, OFFICIAL_GNIOT_PAGE } from '../../data/locations';
import { 
  Compass, 
  Map as MapIcon, 
  Columns, 
  Sun, 
  Moon, 
  Database, 
  Menu, 
  ExternalLink,
  GraduationCap
} from 'lucide-react';

interface TopBarProps {
  viewMode: ViewMode;
  onSetViewMode: (mode: ViewMode) => void;
  isDarkMode: boolean;
  onToggleDarkMode: () => void;
  isSidebarOpen: boolean;
  onToggleSidebar: () => void;
  onOpenDatabaseEditor: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  viewMode,
  onSetViewMode,
  isDarkMode,
  onToggleDarkMode,
  isSidebarOpen,
  onToggleSidebar,
  onOpenDatabaseEditor
}) => {
  return (
    <header className="h-16 px-4 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between z-30 select-none transition-colors">
      {/* Left: Brand & Sidebar Toggle */}
      <div className="flex items-center space-x-3">
        <button
          onClick={onToggleSidebar}
          className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          title={isSidebarOpen ? 'Collapse Directory' : 'Expand Directory'}
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="flex items-center space-x-2.5">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-blue-700 via-indigo-600 to-indigo-500 text-white flex items-center justify-center shadow-md shadow-indigo-500/20">
            <GraduationCap className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h1 className="text-sm font-black tracking-tight text-slate-900 dark:text-white uppercase">
                GNIOT Navigator
              </h1>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
              Greater Noida Institute of Technology • Knowledge Park II
            </p>
          </div>
        </div>
      </div>

      {/* Center: View Mode Switcher Pills (Map / Split / Virtual Tour) */}
      <div className="hidden md:flex items-center p-1 bg-slate-100 dark:bg-slate-800/80 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 shadow-inner">
        <button
          onClick={() => onSetViewMode('map')}
          className={`px-3.5 py-1.5 text-xs font-semibold rounded-xl flex items-center space-x-1.5 transition-all duration-150 ${
            viewMode === 'map'
              ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
          }`}
        >
          <MapIcon className="w-3.5 h-3.5" />
          <span>Interactive Map</span>
        </button>

        <button
          onClick={() => onSetViewMode('split')}
          className={`px-3.5 py-1.5 text-xs font-semibold rounded-xl flex items-center space-x-1.5 transition-all duration-150 ${
            viewMode === 'split'
              ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
          }`}
        >
          <Columns className="w-3.5 h-3.5" />
          <span>Split Explorer</span>
        </button>

        <button
          onClick={() => onSetViewMode('tour')}
          className={`px-3.5 py-1.5 text-xs font-semibold rounded-xl flex items-center space-x-1.5 transition-all duration-150 ${
            viewMode === 'tour'
              ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
          }`}
        >
          <Compass className="w-3.5 h-3.5 text-indigo-500 animate-spin-slow" />
          <span>Virtual Tour</span>
        </button>
      </div>

      {/* Right: Actions & Theme Toggle */}
      <div className="flex items-center space-x-2">
        {/* Mobile View Toggle */}
        <div className="flex md:hidden items-center bg-slate-100 dark:bg-slate-800 rounded-xl p-0.5">
          <button
            onClick={() => onSetViewMode(viewMode === 'map' ? 'tour' : 'map')}
            className="px-2 py-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 flex items-center space-x-1"
          >
            {viewMode === 'map' ? (
              <>
                <Compass className="w-3.5 h-3.5" />
                <span>Virtual Tour</span>
              </>
            ) : (
              <>
                <MapIcon className="w-3.5 h-3.5" />
                <span>Map</span>
              </>
            )}
          </button>
        </div>

        {/* Database Editor */}
        <button
          onClick={onOpenDatabaseEditor}
          className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          title="Open Location Database Manager"
        >
          <Database className="w-4 h-4" />
        </button>

        {/* Theme Toggle */}
        <button
          onClick={onToggleDarkMode}
          className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          title={isDarkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
        >
          {isDarkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-600" />}
        </button>

        {/* Official Tour Link Button */}
        <a
          href={OFFICIAL_TOUR_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="hidden lg:inline-flex items-center space-x-1.5 px-3 py-1.5 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-600 dark:text-indigo-400 border border-indigo-200/80 dark:border-indigo-800/80 rounded-xl text-xs font-semibold transition-colors"
        >
          <span>Official Tour</span>
          <ExternalLink className="w-3 h-3" />
        </a>
      </div>
    </header>
  );
};
