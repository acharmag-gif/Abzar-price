// src/hooks/usePriceReviewQueries.js
import { useQuery } from "@tanstack/react-query";
import axios from "../utils/axiosInstance";
import toast from "react-hot-toast";

export function usePriceReviewList(params) {
  return useQuery({
    queryKey: ["price-review", params],
    queryFn: async () => {
      const { data } = await axios.get("/price-review/products/", { params });
      return data;
    },
    staleTime: 15_000,
    keepPreviousData: true,
  });
}

export function useBrands() {
  return useQuery({
    queryKey: ["brands"],
    queryFn: async () => (await axios.get("/brands/")).data || [],
    staleTime: 5 * 60_000,
  });
}

export function useCategories() {
  return useQuery({
    queryKey: ["categories"],
    queryFn: async () => (await axios.get("/categories/")).data || [],
    staleTime: 5 * 60_000,
  });
}

export function useCoworkerOwners() {
  return useQuery({
    queryKey: ["price-review-coworker-owners"],
    queryFn: async () =>
      (await axios.get("/price-review/coworkers/", { params: { distinct: 1 } }))
        .data || [],
    staleTime: 5 * 60_000,
  });
}

export function useSitesForFilter() {
  return useQuery({
    queryKey: ["price-review-sites"],
    queryFn: async () => (await axios.get("/price-review/sites/")).data || [],
    staleTime: 5 * 60_000,
    onError: (err) => {
      console.error("sites fetch error:", err);
      toast.error("خطا در دریافت فهرست سایت‌ها — بعداً تلاش کنید.");
    },
  });
}