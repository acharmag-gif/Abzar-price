import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import api from "../utils/axiosInstance";

const asKey = (k) => (Array.isArray(k) ? k : [k]);

export function useGet(key, url, enabled = true) {
  return useQuery({
    queryKey: asKey(key),
    enabled: enabled && !!url,
    queryFn: async () => (await api.get(url)).data,
    keepPreviousData: true,
    staleTime: 15_000,
    retry: 2,
  });
}

export function usePost(url, invalidateKeys = []) {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: asKey(["POST", url]),
    mutationFn: async (body) => {
      const targetUrl = body?.__url || url;
      const method = (body?.__method || "POST").toUpperCase();
      const payload = { ...body };
      delete payload.__url; delete payload.__method;

      const res = await api.request({
        url: targetUrl,
        method,
        data: payload,
        headers: { "Content-Type": "application/json", Accept: "application/json" },
      });
      return res.data;
    },
    onSuccess: () => invalidateKeys.forEach((k) => qc.invalidateQueries({ queryKey: asKey(k) })),
  });
}

export function usePatch(url, invalidateKeys = []) {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: asKey(["PATCH", url]),
    mutationFn: async (body) => {
      const targetUrl = body?.__url || url;
      const method = (body?.__method || "PATCH").toUpperCase();
      const payload = { ...body };
      delete payload.__url; delete payload.__method;

      const res = await api.request({
        url: targetUrl,
        method,
        data: payload,
        headers: { "Content-Type": "application/json", Accept: "application/json" },
      });
      return res.data;
    },
    onSuccess: () => invalidateKeys.forEach((k) => qc.invalidateQueries({ queryKey: asKey(k) })),
  });
}

export function useDelete(url, invalidateKeys = []) {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: asKey(["DELETE", url]),
    mutationFn: async (body) => {
      const targetUrl = body?.__url || url;
      const method = (body?.__method || "DELETE").toUpperCase();

      const res = await api.request({
        url: targetUrl,
        method,
        headers: { Accept: "application/json" },
      });
      return res.data;
    },
    onSuccess: () => invalidateKeys.forEach((k) => qc.invalidateQueries({ queryKey: asKey(k) })),
  });
}
