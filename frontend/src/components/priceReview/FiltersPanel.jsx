import { useQuery } from "@tanstack/react-query";
import { fetchSites, fetchCoworkers } from "./api";
import { Search, Filter } from "lucide-react";
import { useState } from "react";

export default function FiltersPanel({
  q,
  setQ,
  status,
  setStatus,
  selectedSite,
  setSelectedSite,
  selectedCoworker,
  setSelectedCoworker,
}) {
  const [isFilterOpen, setIsFilterOpen] = useState(false);

  const { data: sites, isLoading: sitesLoading } = useQuery({
    queryKey: ["sites"],
    queryFn: fetchSites,
  });

  const { data: coworkers, isLoading: coworkersLoading } = useQuery({
    queryKey: ["coworkers"],
    queryFn: fetchCoworkers,
  });

  return (
    <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-4 md:p-6 mb-8">
      <div className="flex flex-col md:flex-row gap-4 items-center">
        {/* Search Input */}
        <div className="relative flex-grow w-full md:w-auto">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="جستجو نام محصول..."
            className="w-full pl-10 pr-4 py-3 rounded-xl border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all duration-200"
          />
        </div>

        {/* Mobile Filter Toggle */}
        <button
          onClick={() => setIsFilterOpen(!isFilterOpen)}
          className="md:hidden flex items-center gap-2 bg-blue-500 text-white px-4 py-2 rounded-xl hover:bg-blue-600 transition-all duration-200"
        >
          <Filter className="w-5 h-5" />
          <span>فیلترها</span>
        </button>

        {/* Filters */}
        <div
          className={`w-full md:flex md:gap-4 items-center ${
            isFilterOpen ? "block" : "hidden md:block"
          }`}
        >
          {/* Status Select */}
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="w-full md:w-auto px-4 py-3 rounded-xl border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all duration-200"
          >
            <option value="">همه وضعیت‌ها</option>
            <option value="pending">در انتظار</option>
            <option value="approved">تایید شده</option>
          </select>

          {/* Sites Select */}
          <select
            value={selectedSite}
            onChange={(e) => setSelectedSite(e.target.value)}
            disabled={sitesLoading}
            className="w-full md:w-auto px-4 py-3 rounded-xl border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all duration-200 disabled:opacity-50"
          >
            <option value="">انتخاب سایت</option>
            {sites?.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          {/* Coworkers Select */}
          <select
            value={selectedCoworker}
            onChange={(e) => setSelectedCoworker(e.target.value)}
            disabled={coworkersLoading}
            className="w-full md:w-auto px-4 py-3 rounded-xl border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all duration-200 disabled:opacity-50"
          >
            <option value="">انتخاب همکار</option>
            {coworkers?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );
}