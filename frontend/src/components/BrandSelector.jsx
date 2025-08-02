import React, { useState, useEffect, useMemo } from "react";
import axios from "../utils/axiosInstance";

function BrandSelector({ onSelect }) {
  const [brands, setBrands] = useState([]);
  const [selectedBrandId, setSelectedBrandId] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    setLoading(true);
    axios
      .get("http://localhost:8000/api/brands/")
      .then((res) => {
        const data = Array.isArray(res.data) ? res.data : [];
        setBrands(data);
        setLoading(false);
      })
      .catch(() => {
        setError("خطا در دریافت برندها");
        setLoading(false);
      });
  }, []);

  const handleChange = (e) => {
    const brandId = parseInt(e.target.value);
    setSelectedBrandId(brandId);
    onSelect(brandId);
  };

  const brandOptions = useMemo(() => {
    return brands.map((brand) => (
      <option key={brand.id} value={brand.id}>
        {brand.name}
      </option>
    ));
  }, [brands]);

  if (loading) return <p>در حال بارگذاری برندها...</p>;
  if (error) return <p>{error}</p>;
  return (
    <select
      value={selectedBrandId}
      onChange={handleChange}
      className="border rounded px-3 py-2 mb-6 w-full max-w-sm"
    >
      <option value="" disabled>
        یک برند انتخاب کنید
      </option>
      {brandOptions}
    </select>
  );
}

export default BrandSelector;
