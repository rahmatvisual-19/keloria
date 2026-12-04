"use client";

import React, { createContext, useCallback, useContext } from "react";
import { useLogoutMutation, useMeQuery } from "@/lib/api/auth";
import { ModuleCode, PermissionAction, SessionUser } from "@/lib/types/domain";

interface AuthSessionContextValue {
  sessionUser: SessionUser | null;
  isAuthLoading: boolean;
  isOwner: boolean;
  isManagerOrOwner: boolean;
  can: (moduleCode: ModuleCode, action: PermissionAction) => boolean;
  refetchSession: () => Promise<unknown>;
  logoutSession: () => Promise<void>;
}

const AuthSessionContext = createContext<AuthSessionContextValue | null>(null);

export function AuthSessionProvider({ children }: { children: React.ReactNode }) {
  const { data, isLoading, refetch } = useMeQuery(true);
  const logoutMutation = useLogoutMutation();

  const sessionUser = data ?? null;
  const isOwner = sessionUser?.role_name === "Owner";
  const isManagerOrOwner =
    sessionUser?.role_name === "Owner" || sessionUser?.role_name === "Manager/SDM";

  const can = useCallback(
    (moduleCode: ModuleCode, action: PermissionAction): boolean => {
      if (!sessionUser) return false;
      return Boolean(sessionUser.permissions?.[moduleCode]?.[action]);
    },
    [sessionUser],
  );

  const logoutSession = useCallback(async () => {
    try {
      await logoutMutation.mutateAsync();
    } catch {
      // Tetap bersihkan sesi client walau request logout gagal
    }
  }, [logoutMutation]);

  return (
    <AuthSessionContext.Provider
      value={{
        sessionUser,
        isAuthLoading: isLoading,
        isOwner,
        isManagerOrOwner,
        can,
        refetchSession: refetch,
        logoutSession,
      }}
    >
      {children}
    </AuthSessionContext.Provider>
  );
}

export function useAuthSession() {
  const ctx = useContext(AuthSessionContext);
  if (!ctx) {
    throw new Error("useAuthSession harus digunakan di dalam AuthSessionProvider.");
  }
  return ctx;
}

