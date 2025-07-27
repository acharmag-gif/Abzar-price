import React, { useState } from "react";

const API_BASE = "http://localhost:8000";

export default function NewPriceListForm({ brandId, onCreated }) {
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("نام لیست قیمت نمی‌تواند خالی باشد.");
      return;
    }
    setLoading(true);
    setError("");

    fetch(`${API_BASE}/company-price-lists/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ brand: brandId, name }),
    })
      .then(async (res) => {
        if (!res.ok) {
          const data = await res.json();
          throw new Error(data.detail || "خطا در ایجاد لیست قیمت");
        }
        return res.json();
      })
      .then((newPriceList) => {
        setName("");
        onCreated(newPriceList);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3 max-w-sm">
      <input
        type="text"
        placeholder="نام لیست قیمت جدید"
        value={name}
        onChange={(e) => setName(e.target.value)}
        className="input input-bordered w-full"
        disabled={loading}
      />
      {error && <p className="text-red-600">{error}</p>}
      <button
        type="submit"
        className={`btn btn-primary ${loading ? "loading" : ""}`}
        disabled={loading}
      >
        ایجاد لیست قیمت
      </button>
    </form>
  );
}
