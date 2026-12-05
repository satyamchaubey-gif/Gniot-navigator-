import React, { useState, useEffect } from 'react';
import { LocationItem, ViewMode, CampusRoute } from './types/navigator';
import { INITIAL_LOCATIONS, CATEGORIES } from './data/locations';
import { TopBar } from './components/Navbar/TopBar';
import { CampusMap } from './components/Map/CampusMap';
import { TourViewer } from './components/Tour/TourViewer';
import { SearchBar } from './components/Search/SearchBar';
import { LocationDirectory } from './components/Directory/LocationDirectory';
import { LocationPanel } from './components/LocationDetails/LocationPanel';
import { DirectionsModal } from './components/Directions/DirectionsModal';
import { DatabaseEditor } from './components/Admin/DatabaseEditor';

export const App: React.FC = () => {
  // Database State with localStorage Persistence
  const [locations, setLocations] = useState<LocationItem[]>(() => {
    try {
      const saved = localStorage.getItem('gniot_locations_db');
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.warn('Failed to parse saved locations:', e);
    }
    return INITIAL_LOCATIONS;
  });

  // UI States
  const [selectedLocation, setSelectedLocation] = useState<LocationItem | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('split');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [tourOnlyFilter, setTourOnlyFilter] = useState<boolean>(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(true);
  const [activeRoute, setActiveRoute] = useState<CampusRoute | null>(null);
  const [directionsModalOpen, setDirectionsModalOpen] = useState<boolean>(false);
  const [directionsTarget, setDirectionsTarget] = useState<LocationItem | null>(null);
  const [databaseEditorOpen, setDatabaseEditorOpen] = useState<boolean>(false);
  const [editingLocation, setEditingLocation] = useState<LocationItem | null>(null);

  // Theme State
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('gniot_theme') === 'dark' || 
        (!localStorage.getItem('gniot_theme') && window.matchMedia('(prefers-color-scheme: dark)').matches);
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('gniot_theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('gniot_theme', 'light');
    }
  }, [isDarkMode]);

  // Save locations to localStorage on changes
  const handleUpdateLocations = (updated: LocationItem[]) => {
    setLocations(updated);
    try {
      localStorage.setItem('gniot_locations_db', JSON.stringify(updated));
    } catch (e) {
      console.error('Failed to save to localStorage:', e);
    }
  };

  const handleResetDefaults = () => {
    if (confirm('Reset all locations to original official verified campus database?')) {
      setLocations(INITIAL_LOCATIONS);
      localStorage.removeItem('gniot_locations_db');
    }
  };

  // Location Selection Handler
  const handleSelectLocation = (loc: LocationItem) => {
    setSelectedLocation(loc);
  };

  // Open Virtual Tour for a Location
  const handleOpenTourForLocation = (loc: LocationItem) => {
    setSelectedLocation(loc);
    // Directly open the virtual tour so the user immediately sees the panoramic experience
    setViewMode('tour');
  };

  // Directions Handlers
  const handleStartDirections = (dest: LocationItem) => {
    setDirectionsTarget(dest);
    setDirectionsModalOpen(true);
  };

  const handleApplyRoute = (route: CampusRoute) => {
    setActiveRoute(route);
    setViewMode('map'); // Switch to map view to show navigation polyline clearly
  };

  const handleClearRoute = () => {
    setActiveRoute(null);
  };

  // Edit Location in Database
  const handleEditLocation = (loc: LocationItem) => {
    setEditingLocation(loc);
    setDatabaseEditorOpen(true);
  };

  return (
    <div className="flex flex-col h-screen w-screen bg-slate-100 dark:bg-slate-950 text-slate-800 dark:text-slate-100 overflow-hidden">
      {/* Top Navigation Bar */}
      <TopBar
        viewMode={viewMode}
        onSetViewMode={setViewMode}
        isDarkMode={isDarkMode}
        onToggleDarkMode={() => setIsDarkMode(!isDarkMode)}
        isSidebarOpen={isSidebarOpen}
        onToggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)}
        onOpenDatabaseEditor={() => {
          setEditingLocation(selectedLocation);
          setDatabaseEditorOpen(true);
        }}
      />

      {/* Main Workspace */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* Collapsible Sidebar: Campus Directory */}
        <div
          className={`h-full transition-all duration-300 z-20 ${
            isSidebarOpen 
              ? 'w-80 md:w-96 flex-shrink-0' 
              : 'w-0 overflow-hidden'
          }`}
        >
          {isSidebarOpen && (
            <LocationDirectory
              locations={locations}
              selectedLocation={selectedLocation}
              onSelectLocation={handleSelectLocation}
              onOpenTourForLocation={handleOpenTourForLocation}
              onStartDirections={handleStartDirections}
              selectedCategory={selectedCategory}
              onSelectCategory={setSelectedCategory}
              categories={CATEGORIES}
              tourOnlyFilter={tourOnlyFilter}
              onToggleTourOnlyFilter={() => setTourOnlyFilter(!tourOnlyFilter)}
            />
          )}
        </div>

        {/* Central Display Area: Map and/or Virtual Tour Viewer */}
        <div className="flex-1 flex flex-col md:flex-row h-full w-full relative overflow-hidden">
          {/* Map Section */}
          <div
            className={`relative transition-all duration-300 ${
              viewMode === 'map'
                ? 'h-full w-full flex-1'
                : viewMode === 'split'
                ? 'h-1/2 md:h-full w-full md:w-1/2 flex-1 border-b md:border-b-0 md:border-r border-slate-200 dark:border-slate-800'
                : 'hidden'
            }`}
          >
            {/* Floating Top Search Bar */}
            <div className="absolute top-4 left-4 right-4 z-20 pointer-events-none">
              <div className="pointer-events-auto">
                <SearchBar
                  locations={locations}
                  onSelectLocation={handleSelectLocation}
                  onOpenTourForLocation={handleOpenTourForLocation}
                  selectedCategory={selectedCategory}
                  onSelectCategory={setSelectedCategory}
                  categories={CATEGORIES}
                />
              </div>
            </div>

            {/* Interactive Leaflet Map */}
            <CampusMap
              locations={locations}
              selectedLocation={selectedLocation}
              onSelectLocation={handleSelectLocation}
              activeRoute={activeRoute}
              isDarkMode={isDarkMode}
              viewMode={viewMode}
            />

            {/* Floating Location Information Panel */}
            {selectedLocation && (
              <LocationPanel
                location={selectedLocation}
                onClose={() => setSelectedLocation(null)}
                onOpenTour={handleOpenTourForLocation}
                onStartDirections={handleStartDirections}
                onEditLocation={handleEditLocation}
              />
            )}
          </div>

          {/* Virtual Tour Section */}
          <div
            className={`relative transition-all duration-300 ${
              viewMode === 'tour'
                ? 'h-full w-full flex-1'
                : viewMode === 'split'
                ? 'h-1/2 md:h-full w-full md:w-1/2 flex-1'
                : 'hidden'
            }`}
          >
            <TourViewer
              selectedLocation={selectedLocation}
              isSplitView={viewMode === 'split'}
              onToggleExpand={() => setViewMode(viewMode === 'split' ? 'tour' : 'split')}
              isExpanded={viewMode === 'tour'}
              onBackToMap={() => setViewMode('map')}
            />
          </div>
        </div>
      </div>

      {/* Directions Modal */}
      {directionsModalOpen && (
        <DirectionsModal
          locations={locations}
          destination={directionsTarget || locations[0]}
          onClose={() => setDirectionsModalOpen(false)}
          onApplyRoute={handleApplyRoute}
          onClearRoute={handleClearRoute}
        />
      )}

      {/* Database Editor Modal */}
      {databaseEditorOpen && (
        <DatabaseEditor
          locations={locations}
          onUpdateLocations={handleUpdateLocations}
          onResetDefaults={handleResetDefaults}
          onClose={() => setDatabaseEditorOpen(false)}
          initialEditLocation={editingLocation}
        />
      )}
    </div>
  );
};
export default App;
