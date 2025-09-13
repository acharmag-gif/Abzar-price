import React from "react";
import {
  useBrands,
  useCategories,
  useCoworkerOwners,
  useSitesForFilter,
} from "../../hooks/usePriceReviewQueries";
export default function FilterBar({
  q,
  setQ,
  brandId,
  setBrandId,
  categoryId,
  setCategoryId,
  coworkerUserId,
  setCoworkerUserId,
  siteId,
  setSiteId,
  openFilters,
}) {
  const { data: brands } = useBrands();
  const { data: categories } = useCategories();
  const { data: owners } = useCoworkerOwners();
  const { data: sites } = useSitesForFilter();

  if (!openFilters) return null;

  return (
    <div className="mb-3 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-2">
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="جستجو…"
        className="px-2 py-1.5 rounded-md border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200"
      />
      <select
        value={brandId}
        onChange={(e) => setBrandId(e.target.value)}
        className="px-2 py-1.5 rounded-md border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200"
      >
        <option value="">برند</option>
        {(brands || []).map((b) => (
          <option key={b.id} value={b.id}>
            {b.name}
          </option>
        ))}
      </select>
      <select
        value={categoryId}
        onChange={(e) => setCategoryId(e.target.value)}
        className="px-2 py-1.5 rounded-md border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200"
      >
        <option value="">دسته</option>
        {(categories || []).map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
      <select
        value={coworkerUserId}
        onChange={(e) => setCoworkerUserId(e.target.value)}
        className="px-2 py-1.5 rounded-md border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200"
      >
        <option value="">همکار</option>
        {(owners || []).map((o) => (
          <option key={o.user_id} value={o.user_id}>
            {o.username}
          </option>
        ))}
      </select>
      <select
        value={siteId}
        onChange={(e) => setSiteId(e.target.value)}
        className="px-2 py-1.5 rounded-md border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200"
      >
        <option value="">سایت</option>
        {(sites || []).map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>
    </div>
  );
}
