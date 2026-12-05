import React, { useState } from 'react';
import { LocationItem, LocationCategory, VerificationStatus } from '../../types/navigator';
import { CATEGORIES, OFFICIAL_TOUR_URL } from '../../data/locations';
import { 
  X, 
  Database, 
  Plus, 
  Download, 
  RotateCcw, 
  CheckCircle2, 
  Save, 
  Trash2, 
  Search,
  Check
} from 'lucide-react';

interface DatabaseEditorProps {
  locations: LocationItem[];
  onUpdateLocations: (locations: LocationItem[]) => void;
  onResetDefaults: () => void;
  onClose: () => void;
  initialEditLocation?: LocationItem | null;
}

export const DatabaseEditor: React.FC<DatabaseEditorProps> = ({
  locations,
  onUpdateLocations,
  onResetDefaults,
  onClose,
  initialEditLocation
}) => {
  const [selectedLoc, setSelectedLoc] = useState<LocationItem | null>(
    initialEditLocation || locations[0] || null
  );
  const [searchFilter, setSearchFilter] = useState('');
  const [saveNotification, setSaveNotification] = useState(false);

  // Form State
  const [formData, setFormData] = useState<LocationItem>(
    selectedLoc || locations[0]
  );

  const handleSelectLoc = (loc: LocationItem) => {
    setSelectedLoc(loc);
    setFormData(loc);
  };

  const handleInputChange = (field: keyof LocationItem, value: any) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const handleCoordChange = (field: 'lat' | 'lng', val: number) => {
    setFormData(prev => ({
      ...prev,
      coordinates: prev.coordinates 
        ? { ...prev.coordinates, [field]: val }
        : { lat: 28.46118, lng: 77.49520, [field]: val }
    }));
  };

  const handleSaveCurrent = () => {
    const updated = locations.map(l => l.id === formData.id ? formData : l);
    // If it's a new item not in list
    if (!locations.some(l => l.id === formData.id)) {
      updated.push(formData);
    }
    onUpdateLocations(updated);
    setSaveNotification(true);
    setTimeout(() => setSaveNotification(false), 2000);
  };

  const handleAddNew = () => {
    const newId = `custom-loc-${Date.now()}`;
    const newLocation: LocationItem = {
      id: newId,
      name: 'New Campus Location',
      category: 'Academic & Classrooms',
      description: 'Newly registered campus location.',
      coordinates: { lat: 28.46118, lng: 77.49520 },
      buildingId: 'BLOCK-NEW',
      buildingName: 'Campus Block',
      floor: 'Ground Floor',
      roomNumber: null,
      virtualTourAvailable: false,
      tourSceneId: null,
      tourPanoId: null,
      tourNavigationPath: null,
      permittedTourUrl: OFFICIAL_TOUR_URL,
      verificationStatus: 'unverified',
      facilities: ['Wi-Fi'],
      tags: ['new', 'facility']
    };
    setSelectedLoc(newLocation);
    setFormData(newLocation);
  };

  const handleDelete = (id: string) => {
    if (confirm('Are you sure you want to delete this location?')) {
      const updated = locations.filter(l => l.id !== id);
      onUpdateLocations(updated);
      if (updated.length > 0) {
        setSelectedLoc(updated[0]);
        setFormData(updated[0]);
      }
    }
  };

  const handleExportJSON = () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(locations, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', 'gniot_campus_locations.json');
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const filtered = locations.filter(l => 
    l.name.toLowerCase().includes(searchFilter.toLowerCase()) ||
    l.category.toLowerCase().includes(searchFilter.toLowerCase()) ||
    l.buildingName.toLowerCase().includes(searchFilter.toLowerCase())
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fade-in">
      <div className="w-full max-w-4xl h-[85vh] bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50">
          <div className="flex items-center space-x-2">
            <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center">
              <Database className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                GNIOT Campus Location Database Editor
              </h3>
              <p className="text-[11px] text-slate-500">
                Manage verified coordinates, building IDs, tour scene mappings & accuracy
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <button
              onClick={handleExportJSON}
              className="p-1.5 px-3 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-xl flex items-center space-x-1.5 transition-colors"
              title="Download database as JSON file"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export JSON</span>
            </button>
            <button
              onClick={onResetDefaults}
              className="p-1.5 px-3 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-xl flex items-center space-x-1.5 transition-colors"
              title="Reset all locations to official defaults"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Defaults</span>
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Content Body: Split view (List on left, Edit Form on right) */}
        <div className="flex-1 flex overflow-hidden">
          {/* Left Column: Location List */}
          <div className="w-72 border-r border-slate-200 dark:border-slate-800 flex flex-col bg-slate-50/50 dark:bg-slate-900/50">
            {/* Search & Add */}
            <div className="p-3 border-b border-slate-200 dark:border-slate-800 space-y-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
                <input
                  type="text"
                  value={searchFilter}
                  onChange={(e) => setSearchFilter(e.target.value)}
                  placeholder="Filter locations..."
                  className="w-full pl-8 pr-2 py-1.5 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none"
                />
              </div>
              <button
                onClick={handleAddNew}
                className="w-full py-1.5 px-3 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold flex items-center justify-center space-x-1 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add New Location</span>
              </button>
            </div>

            {/* List */}
            <div className="flex-1 overflow-y-auto p-2 space-y-1 scrollbar-thin">
              {filtered.map(loc => (
                <div
                  key={loc.id}
                  onClick={() => handleSelectLoc(loc)}
                  className={`p-2 rounded-xl text-xs cursor-pointer transition-colors ${
                    selectedLoc?.id === loc.id
                      ? 'bg-indigo-600 text-white font-semibold'
                      : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="truncate">{loc.name}</span>
                    {loc.verificationStatus === 'verified' && (
                      <CheckCircle2 className={`w-3 h-3 flex-shrink-0 ${
                        selectedLoc?.id === loc.id ? 'text-white' : 'text-emerald-500'
                      }`} />
                    )}
                  </div>
                  <div className={`text-[10px] truncate ${
                    selectedLoc?.id === loc.id ? 'text-indigo-100' : 'text-slate-400'
                  }`}>
                    {loc.category} • {loc.buildingName}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right Column: Edit Form */}
          <div className="flex-1 overflow-y-auto p-6 scrollbar-thin">
            {formData ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
                  <div>
                    <h4 className="text-base font-bold text-slate-900 dark:text-slate-100">
                      Editing: {formData.name}
                    </h4>
                    <p className="text-xs text-slate-500">ID: {formData.id}</p>
                  </div>

                  <div className="flex items-center space-x-2">
                    {saveNotification && (
                      <span className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold flex items-center space-x-1">
                        <Check className="w-4 h-4" />
                        <span>Saved to Database!</span>
                      </span>
                    )}
                    <button
                      onClick={() => handleDelete(formData.id)}
                      className="p-2 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-xl transition-colors"
                      title="Delete Location"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={handleSaveCurrent}
                      className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-xl shadow-md transition-colors flex items-center space-x-1.5"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>Save Changes</span>
                    </button>
                  </div>
                </div>

                {/* Form Fields Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  {/* Name */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">
                      Location Name
                    </label>
                    <input
                      type="text"
                      value={formData.name}
                      onChange={(e) => handleInputChange('name', e.target.value)}
                      className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none"
                    />
                  </div>

                  {/* Category */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">
                      Category
                    </label>
                    <select
                      value={formData.category}
                      onChange={(e) => handleInputChange('category', e.target.value as LocationCategory)}
                      className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none"
                    >
                      {CATEGORIES.filter(c => c !== 'All').map(c => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>

                  {/* Building Name */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">
                      Building / Facility Name
                    </label>
                    <input
                      type="text"
                      value={formData.buildingName}
                      onChange={(e) => handleInputChange('buildingName', e.target.value)}
                      className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none"
                    />
                  </div>

                  {/* Building ID */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">
                      Building Identifier
                    </label>
                    <input
                      type="text"
                      value={formData.buildingId}
                      onChange={(e) => handleInputChange('buildingId', e.target.value)}
                      className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none font-mono"
                    />
                  </div>

                  {/* Floor */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">
                      Floor Level
                    </label>
                    <input
                      type="text"
                      value={formData.floor || ''}
                      onChange={(e) => handleInputChange('floor', e.target.value || null)}
                      placeholder="e.g. Ground Floor, 1st Floor"
                      className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none"
                    />
                  </div>

                  {/* Room Number */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">
                      Room Number
                    </label>
                    <input
                      type="text"
                      value={formData.roomNumber || ''}
                      onChange={(e) => handleInputChange('roomNumber', e.target.value || null)}
                      placeholder="e.g. A-G01, C-312"
                      className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none"
                    />
                  </div>

                  {/* Coordinates */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">
                      Verified Latitude (GPS)
                    </label>
                    <input
                      type="number"
                      step="0.00001"
                      value={formData.coordinates?.lat ?? 28.46118}
                      onChange={(e) => handleCoordChange('lat', parseFloat(e.target.value))}
                      className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">
                      Verified Longitude (GPS)
                    </label>
                    <input
                      type="number"
                      step="0.00001"
                      value={formData.coordinates?.lng ?? 77.49520}
                      onChange={(e) => handleCoordChange('lng', parseFloat(e.target.value))}
                      className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none font-mono"
                    />
                  </div>

                  {/* Verification Status */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">
                      Data Verification Status
                    </label>
                    <select
                      value={formData.verificationStatus}
                      onChange={(e) => handleInputChange('verificationStatus', e.target.value as VerificationStatus)}
                      className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none"
                    >
                      <option value="verified">Verified (Physical Ground & GPS Surveyed)</option>
                      <option value="campus_level">Campus Level (Centroid Approximation)</option>
                      <option value="unverified">Unverified (Pending Verification)</option>
                    </select>
                  </div>

                  {/* Virtual Tour Toggle */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">
                      360° Virtual Tour Available
                    </label>
                    <div className="flex items-center space-x-2 pt-2">
                      <input
                        type="checkbox"
                        checked={formData.virtualTourAvailable}
                        onChange={(e) => handleInputChange('virtualTourAvailable', e.target.checked)}
                        className="w-4 h-4 text-indigo-600 rounded"
                      />
                      <span className="text-xs font-semibold">
                        {formData.virtualTourAvailable ? 'Yes (Scene in TourMkr)' : 'No'}
                      </span>
                    </div>
                  </div>

                  {/* Tour Scene ID */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">
                      Tour Scene Identifier
                    </label>
                    <input
                      type="text"
                      value={formData.tourSceneId || ''}
                      onChange={(e) => handleInputChange('tourSceneId', e.target.value || null)}
                      placeholder="e.g. 9555, 6786, aerial-block-a"
                      className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none font-mono"
                    />
                  </div>

                  {/* Tour Pano ID */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">
                      Tour Pano ID (Marzipano)
                    </label>
                    <input
                      type="number"
                      value={formData.tourPanoId || ''}
                      onChange={(e) => handleInputChange('tourPanoId', e.target.value ? parseInt(e.target.value) : null)}
                      placeholder="e.g. 45193541"
                      className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none font-mono"
                    />
                  </div>

                  {/* Tour Navigation Path */}
                  <div className="md:col-span-2">
                    <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">
                      In-Tour Navigation Breadcrumb Guidance
                    </label>
                    <input
                      type="text"
                      value={formData.tourNavigationPath || ''}
                      onChange={(e) => handleInputChange('tourNavigationPath', e.target.value || null)}
                      placeholder="e.g. Tour Menu > GIMS - PGDM > Podcast Room"
                      className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none"
                    />
                  </div>

                  {/* Description */}
                  <div className="md:col-span-2">
                    <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">
                      Description
                    </label>
                    <textarea
                      rows={3}
                      value={formData.description}
                      onChange={(e) => handleInputChange('description', e.target.value)}
                      className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none resize-none leading-relaxed"
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className="py-20 text-center text-slate-400">
                Select a location to edit its properties
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
