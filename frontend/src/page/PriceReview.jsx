import { useState } from "react";
import FiltersPanel from "../components/priceReview/FiltersPanel";
import ProductList from "../components/priceReview/ProductList";

export default function PriceReviewPage() {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("pending");

  return (
    <div className="p-6 space-y-6">
      <h2 className="text-xl font-bold">بررسی قیمت‌ها</h2>
      <FiltersPanel q={q} setQ={setQ} status={status} setStatus={setStatus} />
      <ProductList status={status} />
    </div>
  );
}
