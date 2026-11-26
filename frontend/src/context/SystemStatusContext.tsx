import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { healthApi } from '@/services/phishguardApi';
import type { SystemHealthResponse } from '@/types/api';

interface SystemStatusContextValue {
  health: SystemHealthResponse;
  isChecking: boolean;
  refreshHealth: () => Promise<SystemHealthResponse>;
}

const OFFLINE_SNAPSHOT: SystemHealthResponse = {
  backend: { status: 'checking', message: 'Probing FastAPI backend...' },
  database: { status: 'checking', message: 'Checking SQLite store...' },
  mlModel: { status: 'checking', message: 'Checking ML artifacts...' },
  blockchain: { status: 'checking', message: 'Checking Ethereum RPC...' },
  checkedAt: new Date().toISOString(),
};

const SystemStatusContext = createContext<SystemStatusContextValue | undefined>(undefined);

export function SystemStatusProvider({ children }: { children: React.ReactNode }) {
  const [health, setHealth] = useState<SystemHealthResponse>(OFFLINE_SNAPSHOT);
  const [isChecking, setIsChecking] = useState<boolean>(false);

  const refreshHealth = useCallback(async (): Promise<SystemHealthResponse> => {
    setIsChecking(true);
    try {
      const res = await healthApi.get();
      setHealth(res);
      return res;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach FastAPI backend.';
      const fallback: SystemHealthResponse = {
        backend: { status: 'offline', message: msg },
        database: { status: 'offline', message: 'Database unreachable while backend is offline.' },
        mlModel: { status: 'offline', message: 'ML model unreachable while backend is offline.' },
        blockchain: { status: 'offline', message: 'Ethereum RPC unreachable while backend is offline.' },
        checkedAt: new Date().toISOString(),
      };
      setHealth(fallback);
      return fallback;
    } finally {
      setIsChecking(false);
    }
  }, []);

  useEffect(() => {
    void refreshHealth();
  }, [refreshHealth]);

  const value = useMemo(
    () => ({ health, isChecking, refreshHealth }),
    [health, isChecking, refreshHealth],
  );

  return <SystemStatusContext.Provider value={value}>{children}</SystemStatusContext.Provider>;
}

export function useSystemStatus(): SystemStatusContextValue {
  const ctx = useContext(SystemStatusContext);
  if (!ctx) throw new Error('useSystemStatus must be used within SystemStatusProvider');
  return ctx;
}
