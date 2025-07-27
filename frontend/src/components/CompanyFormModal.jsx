import React, { useState, useEffect } from "react";
import axios from "axios";

export default function CompanyFormModal({ company, onSuccess, onClose }) {
  const [formData, setFormData] = useState({
    name: "",
    price: "",
    brand: "", // برند اضافه شد
  });

  const [brands, setBrands] = useState([]);

  useEffect(() => {
    // گرفتن برندها از API
    axios.get("http://localhost:8000/api/brands/").then((res) => {
      setBrands(res.data);
    });

    if (company) {
      setFormData({
        name: company.name,
        price: company.price,
        brand: company.brand?.id || "", // در حالت ویرایش
      });
    }
  }, [company]);

  const handleChange = (e) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (company) {
      await axios.put(`http://localhost:8000/api/company-price-lists/${company.id}/`, formData);
    } else {
      await axios.post("http://localhost:8000/api/company-price-lists/", formData);
    }
    onSuccess();
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-30 flex items-center justify-center z-50">
      <div className="bg-white p-6 rounded shadow-md w-full max-w-md">
        <h2 className="text-lg font-bold mb-4">
          {company ? "ویرایش لیست قیمت شرکت" : "ایجاد لیست قیمت جدید"}
        </h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-semibold">نام لیست قیمت:</label>
            <input
              name="name"
              value={formData.name}
              onChange={handleChange}
              className="w-full border rounded px-3 py-2 mt-1"
              required
            />
          </div>
          <div>
            <label className="block text-sm font-semibold">قیمت:</label>
            <input
              name="price"
              value={formData.price}
              onChange={handleChange}
              className="w-full border rounded px-3 py-2 mt-1"
              required
              type="number"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold">برند:</label>
            <select
              name="brand"
              value={formData.brand}
              onChange={handleChange}
              className="w-full border rounded px-3 py-2 mt-1"
              required
            >
              <option value="">انتخاب برند</option>
              {brands.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-gray-300 rounded"
            >
              انصراف
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
            >
              ذخیره
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
