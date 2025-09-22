import { useState } from "react";
import FiltersPanel from "../components/priceReview/FiltersPanel";
import ProductList from "../components/priceReview/ProductList";

export default function PriceReviewPage() {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("pending");
  const [selectedSite, setSelectedSite] = useState("");
  const [selectedCoworker, setSelectedCoworker] = useState("");

  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-50 to-gray-100 dark:from-gray-900 dark:to-gray-800">
      <div className="container mx-auto px-4 py-8 max-w-7xl">
        <h2 className="text-3xl md:text-4xl font-extrabold text-gray-900 dark:text-white mb-8 tracking-tight">
          بررسی قیمت‌ها
        </h2>
        <FiltersPanel
          q={q}
          setQ={setQ}
          status={status}
          setStatus={setStatus}
          selectedSite={selectedSite}
          setSelectedSite={setSelectedSite}
          selectedCoworker={selectedCoworker}
          setSelectedCoworker={setSelectedCoworker}
        />
        <ProductList
          q={q}
          status={status}
          selectedSite={selectedSite}
          selectedCoworker={selectedCoworker}
        />
      </div>
    </div>
  );
}