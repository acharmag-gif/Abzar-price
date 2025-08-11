import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import axiosInstance from "../utils/axiosInstance";

export function useGet(key, url, enabled = true) {
  return useQuery({
    queryKey: key,
    enabled,
    queryFn: async () => (await axiosInstance.get(url)).data,
  });
}

export function usePost(url, invalidateKeys = []) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body) => (await axiosInstance.post(url, body)).data,
    onSuccess: () => invalidateKeys.forEach((k) => qc.invalidateQueries({ queryKey: k })),
  });
}
