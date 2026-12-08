import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useTracking } from '../context/TrackingContext';

export function TrackingPageViews() {
  const location = useLocation();
  const { track, ready } = useTracking();
  const lastPath = useRef<string | null>(null);

  useEffect(() => {
    if (!ready) return;

    const path = `${location.pathname}${location.search}`;
    if (lastPath.current === path) return;

    const sent = track('PageView', { pagePath: path, pageTitle: document.title });
    if (sent) lastPath.current = path;
  }, [location.pathname, location.search, ready, track]);

  return null;
}
