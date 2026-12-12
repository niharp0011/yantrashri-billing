'use client';

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
} from 'react';
import { toast } from 'sonner';
import { normalizeCanonicalRole } from '@/lib/auth/roles';

export interface AppContextType {
  user: any;
  setUser: React.Dispatch<React.SetStateAction<any>>;
  profile: any;
  setProfile: React.Dispatch<React.SetStateAction<any>>;
  refreshProfile: () => Promise<void>;
  refreshUser: () => Promise<void>;
  authInitialized: boolean;
  isOnline: boolean;
  isSidebarCollapsed: boolean;
  toggleSidebar: () => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  isSlowLoading: boolean;
  startSlowLoading: (thresholdMs?: number) => () => void;
}

export const AppContext = createContext<AppContextType>({
  user: null,
  setUser: () => {},
  profile: null,
  setProfile: () => {},
  refreshProfile: async () => {},
  refreshUser: async () => {},
  authInitialized: false,
  isOnline: true,
  isSidebarCollapsed: false,
  toggleSidebar: () => {},
  setSidebarCollapsed: () => {},
  isSlowLoading: false,
  startSlowLoading: () => () => {},
});

export const useApp = () => useContext(AppContext);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<any | null>(null);
  const [profile, setProfile] = useState<any | null>(null);
  const [authInitialized, setAuthInitialized] = useState(false);
  const [isOnline, setIsOnline] = useState(true);

  // Sidebar collapse persistence across all route changes and reloads
  const [isSidebarCollapsed, setIsSidebarCollapsedState] = useState(false);

  // Initialize sidebar preference from localStorage on mount
  useEffect(() => {
    try {
      const saved = localStorage.getItem('yantrashri_sidebar_collapsed');
      if (saved !== null) {
        setIsSidebarCollapsedState(saved === 'true');
      }
    } catch {
      // localStorage may fail in restricted sandboxes
    }
  }, []);

  const toggleSidebar = useCallback(() => {
    setIsSidebarCollapsedState((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('yantrashri_sidebar_collapsed', String(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const setSidebarCollapsed = useCallback((collapsed: boolean) => {
    setIsSidebarCollapsedState(collapsed);
    try {
      localStorage.setItem('yantrashri_sidebar_collapsed', String(collapsed));
    } catch {
      // ignore
    }
  }, []);

  // Fetch authenticated session with race-condition guard so login state is never overwritten
  const authVersionRef = useRef(0);

  const handleSetUser: React.Dispatch<React.SetStateAction<any>> = useCallback((action) => {
    authVersionRef.current += 1;
    setUser(action);
  }, []);

  const refreshUser = useCallback(async () => {
    const requestVersion = ++authVersionRef.current;
    try {
      const res = await fetch('/api/auth/me');
      const data = await res.json();
      if (requestVersion !== authVersionRef.current) return;
      if (data.authenticated && data.user) {
        setUser({
          ...data.user,
          role: normalizeCanonicalRole(data.user.role),
        });
      } else {
        setUser(null);
      }
    } catch {
      if (requestVersion === authVersionRef.current) {
        setUser(null);
      }
    } finally {
      if (requestVersion === authVersionRef.current) {
        setAuthInitialized(true);
      }
    }
  }, []);

  // Fetch business profile
  const refreshProfile = useCallback(async () => {
    try {
      const res = await fetch('/api/settings/profile');
      const data = await res.json();
      if (data.profile) {
        setProfile(data.profile);
      }
    } catch {
      // ignore
    }
  }, []);

  // Cold bootstrap: fetch user & profile once at the app root level
  useEffect(() => {
    refreshUser();
    refreshProfile();
  }, [refreshUser, refreshProfile]);

  // Online / Offline network listeners
  useEffect(() => {
    if (typeof window === 'undefined') return;

    setIsOnline(navigator.onLine);

    const handleOnline = () => {
      setIsOnline(true);
      toast.success('Connection restored: Online mode');
    };

    const handleOffline = () => {
      setIsOnline(false);
      toast.warning('Internet offline: Local offline sync queue active');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Smart Threshold-Based Loader: triggers only if an action takes >300ms
  const [isSlowLoading, setIsSlowLoading] = useState(false);
  const slowLoadingCount = useRef(0);

  const startSlowLoading = useCallback((thresholdMs: number = 300) => {
    slowLoadingCount.current += 1;
    let timerFired = false;

    const timer = setTimeout(() => {
      if (slowLoadingCount.current > 0) {
        timerFired = true;
        setIsSlowLoading(true);
      }
    }, thresholdMs);

    return () => {
      clearTimeout(timer);
      slowLoadingCount.current = Math.max(0, slowLoadingCount.current - 1);
      if (slowLoadingCount.current === 0) {
        setIsSlowLoading(false);
      }
    };
  }, []);

  return (
    <AppContext.Provider
      value={{
        user,
        setUser: handleSetUser,
        profile,
        setProfile,
        refreshProfile,
        refreshUser,
        authInitialized,
        isOnline,
        isSidebarCollapsed,
        toggleSidebar,
        setSidebarCollapsed,
        isSlowLoading,
        startSlowLoading,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};
