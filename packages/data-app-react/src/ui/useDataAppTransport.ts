import {
  getDataAppTransport,
  type IframeTransport,
} from '@altertable/data-app/client';
import { localFrameBridge } from '@altertable/data-app/internal';
import { useEffect, useState } from 'react';

type LaterTransportMethods = 'setActions' | 'onAction' | 'supportContentSizing';

/** A bootstrap from an older SDK can install the window's transport, so methods
 * added since then may be missing. */
export type InstalledTransport = Omit<IframeTransport, LaterTransportMethods> &
  Partial<Pick<IframeTransport, LaterTransportMethods>>;

/** The parent bridge, once installed or verified; undefined for standalone pages. */
export function useDataAppTransport(): InstalledTransport | undefined {
  const [transport, setTransport] = useState<InstalledTransport | undefined>(
    getDataAppTransport
  );

  useEffect(() => {
    if (transport) return;
    let disposed = false;
    void localFrameBridge()
      ?.connect?.()
      .then(bridge => {
        if (!disposed) setTransport(bridge);
      })
      .catch(() => {});

    return () => {
      disposed = true;
    };
  }, [transport]);

  return transport;
}
