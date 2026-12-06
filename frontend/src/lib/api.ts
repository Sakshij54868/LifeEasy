import { useMemo } from "react";
import axios from "axios";
import { useAuth } from "@clerk/react";
import { useQuery } from "@tanstack/react-query";
import type { Me } from "@/types";

export function useApi() {
  const { getToken } = useAuth();
  return useMemo(() => {
    const inst = axios.create({ baseURL: `${process.env.REACT_APP_BACKEND_URL}/api` });
    inst.interceptors.request.use(async (cfg) => {
      const token = await getToken();
      if (token) cfg.headers.Authorization = `Bearer ${token}`;
      return cfg;
    });
    return inst;
  }, [getToken]);
}

export function errMsg(e: any): string {
  const d = e?.response?.data?.detail;
  if (Array.isArray(d)) return d.map((x) => x.msg).join(", ");
  return d || e?.message || "Something went wrong";
}

export function useMe() {
  const api = useApi();
  const { isSignedIn } = useAuth();
  return useQuery<Me>({
    queryKey: ["me"],
    queryFn: async () => (await api.get("/me")).data,
    enabled: !!isSignedIn,
    staleTime: 60_000,
  });
}

export function useGet<T>(key: any[], url: string, opts: { refetchInterval?: number; enabled?: boolean } = {}) {
  const api = useApi();
  return useQuery<T>({
    queryKey: key,
    queryFn: async () => (await api.get(url)).data,
    refetchInterval: opts.refetchInterval,
    enabled: opts.enabled ?? true,
  });
}
