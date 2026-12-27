import { useCallback, useEffect, useRef, useState } from 'react';
import { LatLng } from '../types/navigator';

export interface LivePosition { point: LatLng; accuracy: number }

export function useGeolocation() {
  const [position, setPosition] = useState<LivePosition | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState(false);
  const watch = useRef<number | null>(null);

  const stop = useCallback(() => {
    if (watch.current !== null) navigator.geolocation.clearWatch(watch.current);
    watch.current = null;
    setActive(false);
  }, []);

  const start = useCallback(() => {
    setError(null);
    if (!window.isSecureContext || !navigator.geolocation) {
      setError('Live location only works when the app is opened over https.');
      return;
    }
    if (watch.current !== null) return;
    setActive(true);
    watch.current = navigator.geolocation.watchPosition(
      p => { setError(null); setPosition({ point: [p.coords.latitude, p.coords.longitude], accuracy: p.coords.accuracy }); },
      e => {
        if (e.code === e.PERMISSION_DENIED) {
          setError('Location is blocked. Allow it in your browser settings, or choose a starting place instead.');
          setPosition(null);
          stop();
        } else setError('Looking for your location. It works best outdoors.');
      },
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 }
    );
  }, [stop]);

  useEffect(() => stop, [stop]);
  return { position, error, active, start, stop };
}
