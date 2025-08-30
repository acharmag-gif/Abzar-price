import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import axios from "../utils/axiosInstance";

const EP = {
  bind: "/mirror/bindings/bind/",
  listBindings: (p) => `/mirror/bindings/?${p || ""}`,
  pendingList: (p) => `/mirror/pendings/?${p || ""}`,
  pendingAdminCount: "/mirror/pendings/admin-count/",
  approve: "/mirror/pendings/approve/",
  reject: "/mirror/pendings/reject/",
  logs: (p) => `/mirror/logs/?${p || ""}`,
};

export function useMirrorPendingCount(enabled = true) {
  return useQuery({
    queryKey: ["mirror", "pending-count"],
    queryFn: async () => (await axios.get(EP.pendingAdminCount)).data?.pending_count ?? 0,
    enabled,
    staleTime: 60000,
    refetchOnWindowFocus: false,
  });
}

export function useMirrorPendings(params = "", enabled = true) {
  return useQuery({
    queryKey: ["mirror", "pendings", params],
    queryFn: async () => {
      const { data } = await axios.get(EP.pendingList(params));
      if (Array.isArray(data?.results)) return data;
      return { results: Array.isArray(data) ? data : [], count: data?.count ?? null };
    },
    enabled, keepPreviousData: true, staleTime: 60000, refetchOnWindowFocus: false,
  });
}

export function useMirrorLogs(params = "", enabled = true) {
  return useQuery({
    queryKey: ["mirror", "logs", params],
    queryFn: async () => {
      const { data } = await axios.get(EP.logs(params));
      if (Array.isArray(data?.results)) return data;
      return { results: Array.isArray(data) ? data : [], count: data?.count ?? null };
    },
    enabled, keepPreviousData: true,
  });
}

export function useBindReference() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ reference_id, source_list_id, force = false }) =>
      (await axios.post(EP.bind, { reference_id, source_list_id, force })).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["mirror", "bindings"] });
      qc.invalidateQueries({ queryKey: ["mirror", "pendings"] });
      qc.invalidateQueries({ queryKey: ["mirror", "pending-count"] });
    },
  });
}

export function useApprovePending() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ reference_id }) => (await axios.post(EP.approve, { reference_id })).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["mirror", "pendings"] });
      qc.invalidateQueries({ queryKey: ["mirror", "pending-count"] });
      qc.invalidateQueries();
    },
  });
}

export function useRejectPending() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ reference_id }) => (await axios.post(EP.reject, { reference_id })).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["mirror", "pendings"] });
      qc.invalidateQueries({ queryKey: ["mirror", "pending-count"] });
    },
  });
}
