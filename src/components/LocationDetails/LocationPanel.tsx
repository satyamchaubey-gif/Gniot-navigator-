import React from 'react';
import { LocationItem } from '../../types/navigator';
import { 
  X, 
  Compass, 
  Navigation2, 
  CheckCircle2, 
  Building, 
  Layers, 
  DoorClosed, 
  Share2, 
  ExternalLink,
  Edit3,
  Sparkles,
  MapPin,
  Check
} from 'lucide-react';

interface LocationPanelProps {
  location: LocationItem | null;
  onClose: () => void;
  onOpenTour: (location: LocationItem) => void;
  onStartDirections: (location: LocationItem) => void;
  onEditLocation: (location: LocationItem) => void;
}

export const LocationPanel: React.FC<LocationPanelProps> = ({
  location,
  onClose,
  onOpenTour,
  onStartDirections,
  onEditLocation
}) => {
  const [copied, setCopied] = React.useState(false);

  if (!location) return null;

  const handleCopyLink = () => {
    const text = `${location.name} - GNIOT Campus Navigator (Coordinates: ${location.coordinates?.lat}, ${location.coordinates?.lng})`;
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="absolute bottom-6 left-6 z-20 w-96 max-w-[calc(100vw-3rem)] bg-white/95 dark:bg-slate-900/95 backdrop-blur-md rounded-3xl shadow-2xl border border-slate-200/80 dark:border-slate-800 p-5 overflow-hidden transition-all duration-300 animate-slide-up">
      {/* Top Bar with Category & Close */}
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center space-x-2">
          <span className="px-2.5 py-0.5 text-[11px] font-semibold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800 rounded-full">
            {location.category}
          </span>
          {location.verificationStatus === 'verified' && (
            <span className="flex items-center space-x-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Verified</span>
            </span>
          )}
        </div>
        <button
          onClick={onClose}
          className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Main Location Name & Building */}
      <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 tracking-tight leading-snug">
        {location.name}
      </h3>
      <div className="flex items-center space-x-1.5 text-xs text-slate-500 dark:text-slate-400 mt-1">
        <Building className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
        <span className="truncate">{location.buildingName}</span>
        {location.floor && <span>• {location.floor}</span>}
        {location.roomNumber && <span>({location.roomNumber})</span>}
      </div>

      {/* Description */}
      <p className="text-xs text-slate-600 dark:text-slate-300 mt-2.5 leading-relaxed">
        {location.description}
      </p>

      {/* 360° Virtual Tour Card */}
      <div className="mt-3.5 p-3 rounded-2xl bg-gradient-to-br from-indigo-50/80 to-blue-50/80 dark:from-indigo-950/40 dark:to-slate-900 border border-indigo-200/80 dark:border-indigo-800/60">
        <div className="flex items-start justify-between">
          <div className="flex items-center space-x-2">
            <div className="w-7 h-7 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-md">
              <Compass className="w-4 h-4 animate-spin-slow" />
            </div>
            <div>
              <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                {location.virtualTourAvailable ? 'Interactive Virtual Tour Available' : 'Campus Virtual Tour'}
              </div>
              <div className="text-[10px] text-indigo-600 dark:text-indigo-400 font-medium">
                Official Tour Experience
              </div>
            </div>
          </div>
        </div>

        {location.tourNavigationPath && (
          <div className="mt-2 text-[11px] text-slate-600 dark:text-slate-300 bg-white/80 dark:bg-slate-900/80 p-2 rounded-xl border border-indigo-100 dark:border-indigo-900/60">
            <div className="flex items-center space-x-1 text-[10px] font-semibold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider mb-0.5">
              <Sparkles className="w-3 h-3 text-amber-500" />
              <span>In-Tour Navigation Guide</span>
            </div>
            <div className="text-[11px] font-mono text-slate-700 dark:text-slate-200">
              {location.tourNavigationPath}
            </div>
            {location.tourPanoId && (
              <div className="text-[10px] text-slate-400 font-mono mt-1">
                Pano ID: {location.tourPanoId}
              </div>
            )}
          </div>
        )}

        <button
          onClick={() => onOpenTour(location)}
          className="mt-2.5 w-full py-2 px-3 bg-indigo-600 hover:bg-indigo-500 active:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-md hover:shadow-indigo-500/25 transition-all flex items-center justify-center space-x-1.5"
        >
          <Compass className="w-4 h-4" />
          <span>Explore in Virtual Tour</span>
        </button>
      </div>

      {/* Facilities & Amenities */}
      {location.facilities.length > 0 && (
        <div className="mt-3">
          <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider mb-1.5">
            Key Facilities
          </div>
          <div className="flex flex-wrap gap-1">
            {location.facilities.map((fac, idx) => (
              <span
                key={idx}
                className="px-2 py-0.5 text-[10px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-md border border-slate-200 dark:border-slate-700"
              >
                {fac}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Action Buttons Row */}
      <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
        <button
          onClick={() => onStartDirections(location)}
          className="flex-1 mr-2 py-2 px-3 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold shadow-sm transition-colors flex items-center justify-center space-x-1.5"
        >
          <Navigation2 className="w-3.5 h-3.5" />
          <span>Directions</span>
        </button>

        <button
          onClick={handleCopyLink}
          className="p-2 text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
          title="Copy Location Coordinates"
        >
          {copied ? <Check className="w-4 h-4 text-emerald-500" /> : <Share2 className="w-4 h-4" />}
        </button>

        <button
          onClick={() => onEditLocation(location)}
          className="p-2 text-slate-500 hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
          title="Edit Location Data in Database"
        >
          <Edit3 className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
