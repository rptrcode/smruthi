import { createContext, useContext, type ReactNode } from "react";
import { createPortal } from "react-dom";

interface FanOutContextValue {
  trayHost: HTMLDivElement | null;
  actionHost: HTMLDivElement | null;
  isOpen: boolean;
  closeFanOut: () => void;
}

const FanOutContext = createContext<FanOutContextValue>({
  trayHost: null,
  actionHost: null,
  isOpen: false,
  closeFanOut: () => {},
});

export function FanOutProvider({
  trayHost,
  actionHost,
  isOpen,
  closeFanOut,
  children,
}: FanOutContextValue & { children: ReactNode }) {
  return (
    <FanOutContext.Provider value={{ trayHost, actionHost, isOpen, closeFanOut }}>
      {children}
    </FanOutContext.Provider>
  );
}

export function useFanOut() {
  return useContext(FanOutContext);
}

export function FanOutControls({ children }: { children: ReactNode }) {
  const { trayHost } = useFanOut();
  if (!trayHost) return null;
  return createPortal(children, trayHost);
}

export function TopBarAction({ children }: { children: ReactNode }) {
  const { actionHost } = useFanOut();
  if (!actionHost) return null;
  return createPortal(children, actionHost);
}
