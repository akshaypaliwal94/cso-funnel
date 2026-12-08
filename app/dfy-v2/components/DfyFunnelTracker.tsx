'use client';

import { useEffect } from 'react';

import { trackDfyV3ViewContent, trackDfyViewContent } from '@/lib/track';

/** Landing-page view to the /dfy-v2 pixel, once per session: ViewContent, or vc_event_v3 on /dfy-v3. */
export default function DfyFunnelTracker({ v3 = false }: { v3?: boolean }) {
  useEffect(() => {
    if (v3) trackDfyV3ViewContent();
    else trackDfyViewContent();
  }, [v3]);

  return null;
}
