import { useEffect, useState } from 'react';

import { TODAY_REFRESH_MS } from '@/config/tuning';
import { localDateKey } from '@/domain/dates';
import { now } from '@/platform/clock';

/** Today's local date as 'YYYY-MM-DD'. Re-reads the clock on an interval so it rolls over at midnight. */
export function useToday(): string {
  const [today, setToday] = useState(() => localDateKey(now()));

  useEffect(() => {
    const refresh = () => setToday(localDateKey(now()));
    refresh(); // the date may have changed between first render and mount
    const id = setInterval(refresh, TODAY_REFRESH_MS);
    return () => clearInterval(id);
  }, []);

  return today;
}
