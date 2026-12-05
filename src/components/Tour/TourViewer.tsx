import React, { useState, useRef, useEffect } from 'react';
import { LocationItem } from '../../types/navigator';
import { OFFICIAL_TOUR_URL, OFFICIAL_GNIOT_PAGE } from '../../data/locations';
import { 
  Maximize2, 
  Minimize2, 
  ExternalLink, 
  RotateCcw, 
  Compass, 
  Info, 
  Sparkles,
  AlertCircle,
  HelpCircle,
  Eye,
  Map as MapIcon
} from 'lucide-react';

interface TourViewerProps {
  selectedLocation: LocationItem | null;
  onClose?: () => void;
  isSplitView?: boolean;
  onToggleExpand?: () => void;
  isExpanded?: boolean;
  onBackToMap?: () => void;
}

export const TourViewer: React.FC<TourViewerProps> = ({
  selectedLocation,
  onClose,
  isSplitView = false,
  onToggleExpand,
  isExpanded = false,
  onBackToMap
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [iframeKey, setIframeKey] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [showInstructions, setShowInstructions] = useState(true);

  // Safety auto-dismiss: ensure loading overlay never gets stuck
  useEffect(() => {
    setIsLoading(true);
    const timer = setTimeout(() => {
      setIsLoading(false);
    }, 1800);
    return () => clearTimeout(timer);
  }, [iframeKey]);

  // When selected location changes, reopen the guidance
  useEffect(() => {
    if (selectedLocation) {
      setShowInstructions(true);
    }
  }, [selectedLocation]);

  // Toggle browser fullscreen
  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().then(() => {
        setIsFullscreen(true);
      }).catch(err => {
        console.warn('Fullscreen request denied:', err);
      });
    } else {
      document.exitFullscreen().then(() => {
        setIsFullscreen(false);
      });
    }
  };

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  const handleReload = () => {
    setIsLoading(true);
    setHasError(false);
    setIframeKey(prev => prev + 1);
  };

  return (
    <div 
      ref={containerRef} 
      className={`relative flex flex-col h-full w-full bg-slate-950 text-slate-100 overflow-hidden select-none ${
        isFullscreen ? 'fixed inset-0 z-50' : ''
      }`}
    >
      {/* Top Controls Bar */}
      <div className="flex items-center justify-between px-4 py-2.5 bg-slate-900/95 border-b border-slate-800 backdrop-blur z-20">
        <div className="flex items-center space-x-2 min-w-0">
          <div className="flex items-center justify-center w-7 h-7 rounded-lg bg-indigo-600/20 text-indigo-400 border border-indigo-500/30">
            <Compass className="w-4 h-4 animate-spin-slow" />
          </div>
          <div className="truncate">
            <div className="flex items-center space-x-2">
              <span className="text-xs font-semibold tracking-wide text-indigo-400 uppercase">
                Official 360° Virtual Tour
              </span>
              <span className="px-1.5 py-0.5 text-[10px] font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 rounded">
                Interactive WebGL
              </span>
            </div>
            <p className="text-xs text-slate-300 font-medium truncate">
              {selectedLocation ? selectedLocation.name : 'GNIOT Campus Overview'}
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center space-x-1.5">
          {onBackToMap && (
            <button
              onClick={onBackToMap}
              className="px-2.5 py-1 text-xs font-semibold bg-indigo-600/30 hover:bg-indigo-600/50 text-indigo-300 rounded-lg border border-indigo-500/40 transition-colors flex items-center space-x-1 mr-1"
              title="Return to Campus Map"
            >
              <MapIcon className="w-3.5 h-3.5" />
              <span>Map</span>
            </button>
          )}

          <button
            onClick={() => setShowInstructions(!showInstructions)}
            className={`p-1.5 rounded-md text-xs flex items-center space-x-1 transition-colors ${
              showInstructions 
                ? 'bg-indigo-600/30 text-indigo-300 border border-indigo-500/40' 
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
            }`}
            title="Toggle Tour Navigation Guide"
          >
            <HelpCircle className="w-4 h-4" />
            <span className="hidden sm:inline text-[11px]">Guide</span>
          </button>

          <button
            onClick={handleReload}
            className="p-1.5 text-slate-400 hover:text-slate-200 hover:bg-slate-800 rounded-md transition-colors"
            title="Reload 360° Tour"
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          {onToggleExpand && (
            <button
              onClick={onToggleExpand}
              className="p-1.5 text-slate-400 hover:text-slate-200 hover:bg-slate-800 rounded-md transition-colors"
              title={isExpanded ? 'Restore Split View' : 'Expand Tour View'}
            >
              {isExpanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
          )}

          <button
            onClick={toggleFullscreen}
            className="p-1.5 text-slate-400 hover:text-slate-200 hover:bg-slate-800 rounded-md transition-colors"
            title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          <a
            href={OFFICIAL_TOUR_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="p-1.5 text-slate-400 hover:text-slate-100 hover:bg-slate-800 rounded-md transition-colors flex items-center"
            title="Open in Official TourMkr Tab"
          >
            <ExternalLink className="w-4 h-4" />
          </a>
        </div>
      </div>

      {/* Synchronized Location Breadcrumb Banner */}
      {selectedLocation && showInstructions && (
        <div className="px-4 py-2 bg-indigo-950/80 border-b border-indigo-800/40 text-xs text-indigo-200 flex items-start justify-between z-10 backdrop-blur">
          <div className="flex items-start space-x-2">
            <Sparkles className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold text-white">Target Scene: {selectedLocation.name}</span>
              {selectedLocation.tourNavigationPath ? (
                <div className="text-[11px] text-indigo-300 mt-0.5">
                  <span className="text-amber-300 font-medium">To view inside tour:</span> Open tour menu (top-left) ➔ <span className="text-white font-mono bg-indigo-900/60 px-1 py-0.5 rounded">{selectedLocation.tourNavigationPath}</span>
                </div>
              ) : (
                <div className="text-[11px] text-indigo-300 mt-0.5">
                  Click the corresponding building hotspot or select from the in-tour directory.
                </div>
              )}
              {selectedLocation.tourPanoId && (
                <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                  Official Pano ID: {selectedLocation.tourPanoId} | Angles: θ {selectedLocation.tourCameraAngles?.theta ?? 0}°, φ {selectedLocation.tourCameraAngles?.phi ?? 0}°
                </div>
              )}
            </div>
          </div>
          <button 
            onClick={() => setShowInstructions(false)}
            className="text-slate-400 hover:text-slate-200 text-xs ml-2"
          >
            ✕
          </button>
        </div>
      )}

      {/* Main Iframe Viewer Container */}
      <div className="relative flex-1 w-full h-full bg-black">
        {isLoading && !hasError && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950 z-10 space-y-3">
            <div className="w-10 h-10 border-3 border-indigo-500/20 border-t-indigo-500 rounded-full animate-spin" />
            <div className="text-center">
              <p className="text-sm font-medium text-slate-200">Loading Official GNIOT 360° Tour</p>
              <p className="text-xs text-slate-400">Rendering Marzipano WebGL panoramic engine...</p>
            </div>
          </div>
        )}

        {hasError ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 bg-slate-950 z-10 text-center">
            <AlertCircle className="w-12 h-12 text-amber-400 mb-3" />
            <h3 className="text-base font-semibold text-slate-100 mb-1">
              Embedded Viewer Blocked by Browser Security
            </h3>
            <p className="text-xs text-slate-400 max-w-md mb-4">
              Your browser or network policy has restricted inline iframe display. You can launch the official high-resolution virtual tour directly:
            </p>
            <div className="flex flex-wrap gap-2 justify-center">
              <a
                href={OFFICIAL_TOUR_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center space-x-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-semibold shadow-lg transition-colors"
              >
                <Eye className="w-4 h-4" />
                <span>Launch TourMkr 360° Tour</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <a
                href={OFFICIAL_GNIOT_PAGE}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center space-x-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-semibold border border-slate-700 transition-colors"
              >
                <span>GNIOT Official Portal</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        ) : (
          <iframe
            key={iframeKey}
            ref={iframeRef}
            src={OFFICIAL_TOUR_URL}
            title="GNIOT 360° Virtual Campus Tour"
            className="w-full h-full border-0"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
            allowFullScreen
            onLoad={() => setIsLoading(false)}
            onError={() => {
              setIsLoading(false);
              setHasError(true);
            }}
          />
        )}
      </div>

      {/* Attribution Bar */}
      <div className="px-3 py-1.5 bg-slate-900 border-t border-slate-800/80 text-[10px] text-slate-400 flex items-center justify-between z-10">
        <div className="truncate">
          <span>Official Imagery © GNIOT Group of Institutions • Powered by TourMkr</span>
        </div>
        <div className="flex items-center space-x-3 flex-shrink-0">
          <a 
            href={OFFICIAL_GNIOT_PAGE}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-indigo-400 transition-colors"
          >
            gniotgroup.edu.in
          </a>
          <span>•</span>
          <a 
            href={OFFICIAL_TOUR_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-indigo-400 transition-colors"
          >
            tourmkr.com
          </a>
        </div>
      </div>
    </div>
  );
};
