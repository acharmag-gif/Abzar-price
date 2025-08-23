// src/hooks/api.js
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import api from "../utils/axiosInstance";

export function useGet(key, url, enabled = true) {
  return useQuery({
    queryKey: key,
    enabled,
    queryFn: async () => (await api.get(url)).data
  });
}

export function usePost(url, invalidateKeys = []) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body) => {
      const res = await api.post(url, body, {
        headers: { "Content-Type": "application/json", Accept: "application/json" },
      });
      return res.data;
    },
    onSuccess: () => invalidateKeys.forEach((k) => qc.invalidateQueries({ queryKey: k })),
  });
}

export function usePatch(url, invalidateKeys = []) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body) => {
      const res = await api.patch(url, body, {
        headers: { "Content-Type": "application/json", Accept: "application/json" },
      });
      return res.data;
    },
    onSuccess: () => invalidateKeys.forEach((k) => qc.invalidateQueries({ queryKey: k })),
  });
}

export function useDelete(url, invalidateKeys = []) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const res = await api.delete(url);
      return res.data;
    },
    onSuccess: () => invalidateKeys.forEach((k) => qc.invalidateQueries({ queryKey: k })),
  });
}
