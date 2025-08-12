// src/hooks/api.js
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import api from "../utils/axiosInstance";

export function useGet(key, url, enabled = true) {
  return useQuery({ queryKey: key, enabled, queryFn: async () => (await api.get(url)).data });
}

export function usePost(url, invalidateKeys = []) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body) => (await api.post(url, body)).data,
    onSuccess: () => invalidateKeys.forEach((k) => qc.invalidateQueries({ queryKey: k })),
  });
}
