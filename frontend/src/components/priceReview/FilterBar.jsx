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
  const { data: brands = [], isLoading: loadingBrands } = useBrands();
  const { data: categories = [], isLoading: loadingCategories } = useCategories();
  const { data: owners = [], isLoading: loadingOwners } = useCoworkerOwners();
  const { data: sites = [], isLoading: loadingSites } = useSitesForFilter();

  if (!openFilters) return null;

  const renderOptions = (items, valueKey = "id", labelKey = "name") => {
    if (!items || items.length === 0) {
      return <option value="">هیچ موردی نیست</option>;
    }
    return items.map((item, i) => (
      <option key={item?.[valueKey] || `${labelKey}-${i}`} value={item?.[valueKey] || ""}>
        {item?.[labelKey] || "بدون نام"}
      </option>
    ));
  };

  return (
    <div className="mb-3 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-2">
      {/* سرچ */}
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="جستجو…"
        className="px-2 py-1.5 rounded-md border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200"
      />

      {/* برند */}
      <select
        value={brandId}
        onChange={(e) => setBrandId(e.target.value)}
        disabled={loadingBrands}
        className="px-2 py-1.5 rounded-md border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200"
      >
        <option value="">برند</option>
        {renderOptions(brands, "id", "name")}
      </select>

      {/* دسته */}
      <select
        value={categoryId}
        onChange={(e) => setCategoryId(e.target.value)}
        disabled={loadingCategories}
        className="px-2 py-1.5 rounded-md border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200"
      >
        <option value="">دسته</option>
        {renderOptions(categories, "id", "name")}
      </select>

      {/* همکار */}
      <select
        value={coworkerUserId}
        onChange={(e) => setCoworkerUserId(e.target.value)}
        disabled={loadingOwners}
        className="px-2 py-1.5 rounded-md border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200"
      >
        <option value="">همکار</option>
        {renderOptions(owners, "user_id", "username")}
      </select>

      {/* سایت */}
      <select
        value={siteId}
        onChange={(e) => setSiteId(e.target.value)}
        disabled={loadingSites}
        className="px-2 py-1.5 rounded-md border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200"
      >
        <option value="">سایت</option>
        {renderOptions(sites, "id", "name")}
      </select>
    </div>
  );
}
