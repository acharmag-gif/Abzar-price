import React, { useMemo, useState } from "react";
import axios from "../../utils/axiosInstance";
import { useQuery, useQueries } from "@tanstack/react-query";
import { Search, BadgeCheck, CircleX, FilePlus2, ArrowRight } from "lucide-react";
import { qk } from "../../page/PriceListFlow";
import { motion } from "framer-motion";

async function fetchVendors() {
  const { data } = await axios.get("/users/");
  const arr = Array.isArray(data) ? data : data?.results || [];
  return arr.filter((u) => u.role === "vendor");
}
async function fetchPricelist(vendorId) {
  const { data } = await axios.get(`/pricelistsvendor/?vendor_id=${Number(vendorId)}`);
  if (!data) return null;
  if (Array.isArray(data?.results)) return data.results[0] || null;
  if (Array.isArray(data)) return data[0] || null;
  if (data && data.id) return data;
  return null;
}

const btnHover = { whileHover: { y: -1, scale: 1.02 }, whileTap: { scale: 0.98 } };

export default function VendorPicker({ onPick }) {
  const [filterText, setFilterText] = useState("");

  const { data: vendors = [], isLoading } = useQuery({
    queryKey: qk.vendors,
    queryFn: fetchVendors,
    staleTime: 60_000,
    gcTime: 5 * 60_000,
  });

  const plQueries = useQueries({
    queries: vendors.map((v) => ({
      queryKey: qk.pricelist(v.id),
      queryFn: () => fetchPricelist(v.id),
      enabled: !!v.id,
      staleTime: 60_000,
    })),
  });

  const filtered = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return vendors;
    return vendors.filter(
      (u) =>
        (u.username || "").toLowerCase().includes(q) ||
        (u.email || "").toLowerCase().includes(q) ||
        ((u.first_name || "") + " " + (u.last_name || "")).toLowerCase().includes(q)
    );
  }, [vendors, filterText]);

  return (
    <div className="space-y-4">
      <div className="relative max-w-md w-full">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-primary/60" />
        <input
          type="text"
          placeholder="جستجو نام کاربری یا ایمیل"
          className="input input-bordered input-primary w-full pl-10 pr-4 py-2 rounded-lg focus:ring-2 focus:ring-primary shadow-sm"
          value={filterText}
          onChange={(e) => setFilterText(e.target.value)}
        />
      </div>

      {isLoading ? (
        <div className="text-center animate-pulse text-primary/50">در حال بارگذاری همکارها...</div>
      ) : filtered.length === 0 ? (
        <ul className="w-full max-w-4xl bg-white rounded-xl shadow-md divide-y">
          <li className="p-4 text-center text-primary/50">همکاری پیدا نشد</li>
        </ul>
      ) : (
        <ul className="w-full max-w-4xl bg-white rounded-xl shadow-md divide-y">
          {filtered.map((v) => {
            const q = plQueries.find((q) => q?.queryKey?.[1] === v.id);
            const pl = q?.data ?? null;
            const hasList = !!pl && Array.isArray(pl?.items) && pl.items.length > 0;
            const expired = hasList && pl?.expires_at ? new Date(pl.expires_at).getTime() < Date.now() : false;
            const itemsCount = Array.isArray(pl?.items) ? pl.items.length : 0;

            return (
              <motion.li
                key={v.id}
                className="flex items-center gap-4 p-4 hover:bg-primary/5 transition-all cursor-pointer rounded-md"
                onClick={() => onPick(v.id)}
                title="انتخاب همکار"
                layout
              >
                <div className="flex-grow min-w-0">
                  <p className="font-semibold truncate text-primary">{v.username}</p>
                  <p className="text-sm text-primary/60 truncate">{v.email || "—"}</p>

                  <div className="flex items-center gap-2 mt-1 flex-wrap">
                    <span className="badge badge-outline text-xs">
                      {(v.first_name || "") + " " + (v.last_name || "")}
                    </span>

                    {!hasList ? (
                      <span className="badge badge-warning gap-1 text-xs">
                        <FilePlus2 className="h-3 w-3" /> لیست ندارد
                      </span>
                    ) : expired ? (
                      <span className="badge badge-error gap-1 text-xs">
                        <CircleX className="h-3 w-3" /> منقضی
                      </span>
                    ) : (
                      <span className="badge badge-success gap-1 text-xs">
                        <BadgeCheck className="h-3 w-3" /> فعال
                      </span>
                    )}

                    {hasList && (
                      <>
                        <span className="badge badge-outline text-xs">آیتم: {itemsCount}</span>
                        <span className="badge badge-outline text-xs">
                          انقضا: {pl?.expires_at ? new Date(pl.expires_at).toLocaleString("fa-IR") : "—"}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-shrink-0">
                  <motion.button {...btnHover} className="btn btn-primary btn-sm">
                    ادامه <ArrowRight className="h-4 w-4" />
                  </motion.button>
                </div>
              </motion.li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
