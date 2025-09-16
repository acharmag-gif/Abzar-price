// src/hooks/usePriceReviewQueries.js
import { useQuery } from "@tanstack/react-query";
import axios from "../utils/axiosInstance";
import toast from "react-hot-toast";

export function usePriceReviewList(params) {
  return useQuery({
    queryKey: ["price-review", params],
    queryFn: async () => {
      try {
        const { data } = await axios.get("/price-review/products/", { params });
        if (data && typeof data === "object") return data;
        return {
          results: [],
          count: 0,
          page: params?.page ?? 1,
          limit: params?.limit ?? 10,
        };
      } catch (err) {
        toast.error("عدم دسترسی به لیست مرور قیمت‌ها (API 404/خطا)");
        return {
          results: [],
          count: 0,
          page: params?.page ?? 1,
          limit: params?.limit ?? 10,
          _fetchError: true,
          _errorMessage:
            err?.response?.data?.detail || err?.message || "Request failed",
        };
      }
    },
    retry: 1,  // بهبود: retry یک بار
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

export function useCoworkerCandidates(productId, opts = {}) {
  return useQuery({
    queryKey: ["coworker-candidates", productId],
    queryFn: async () => {
      if (!productId) return null;
      const { data } = await axios.get(
        `/price-review/product/${productId}/coworker-candidates/`,  // تغییر: product بدون s
        { params: { order: opts.order || "newest", include_stats: 1 } }
      );
      return data;
    },
    enabled: Boolean(productId),
    staleTime: 30_000,
    retry: 1,  // بهبود
    onError: () => toast.error("خطا در بارگذاری پیشنهادهای coworker"),
  });
}