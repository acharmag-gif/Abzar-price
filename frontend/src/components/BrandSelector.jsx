import React, { useState, useEffect, useRef } from "react";

const BrandSelector = ({ brands, selectedBrandId, setSelectedBrandId, setCurrentStep }) => {
  const [searchTerm, setSearchTerm] = useState("");
  const [filteredBrands, setFilteredBrands] = useState(brands);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const dropdownRef = useRef(null);

  // ذخیره اسم برند انتخاب‌شده در یک state جدا (اختیاری، می‌توان از selectedBrandId و brands هم استفاده کرد)
  const [selectedBrandName, setSelectedBrandName] = useState("");

  useEffect(() => {
    // وقتی brands یا selectedBrandId تغییر کرد، اسم برند انتخاب شده را بگیر
    if (selectedBrandId) {
      const brand = brands.find((b) => b.id === selectedBrandId);
      setSelectedBrandName(brand ? brand.name : "");
      setSearchTerm(""); // پاک کردن سرچ چون برند انتخاب شده داریم
      setIsDropdownOpen(false); // بستن لیست دراپ‌داون
    } else {
      setSelectedBrandName("");
    }
  }, [selectedBrandId, brands]);

  useEffect(() => {
    // وقتی سرچ تغییر کرد، فیلتر کن و دراپ‌داون باز کن
    if (searchTerm.length > 0) {
      setFilteredBrands(
        brands.filter((brand) =>
          brand.name.toLowerCase().includes(searchTerm.toLowerCase())
        )
      );
      setIsDropdownOpen(true);
      setSelectedBrandId(null); // اگر سرچ جدید شروع شد، برند انتخاب شده قبلی پاک شود
    } else {
      setIsDropdownOpen(false);
    }
  }, [searchTerm, brands, setSelectedBrandId]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleBrandSelect = (brandId) => {
    setSelectedBrandId(brandId);
    setSearchTerm(""); // پاک کردن سرچ بعد انتخاب برند
    setIsDropdownOpen(false);
  };

  return (
    <div className="relative max-w-xl mx-auto" ref={dropdownRef}>
      <input
        type="text"
        placeholder="جستجوی برند..."
        value={selectedBrandName || searchTerm}
        onChange={(e) => setSearchTerm(e.target.value)}
        className="w-full p-3 border rounded-lg bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500 text-right"
      />
      {isDropdownOpen && (
        <div className="absolute z-10 w-full mt-1 bg-white border border-gray-200 rounded-lg shadow-lg max-h-60 overflow-auto">
          {filteredBrands.length === 0 ? (
            <div className="p-3 text-gray-500 text-right">برندی یافت نشد</div>
          ) : (
            filteredBrands.map((brand) => (
              <div
                key={brand.id}
                className="p-3 hover:bg-blue-50 cursor-pointer text-right"
                onClick={() => handleBrandSelect(brand.id)}
              >
                {brand.name}
              </div>
            ))
          )}
        </div>
      )}
      <div className="flex justify-end mt-6">
        <button
          className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed"
          onClick={() => setCurrentStep(2)}
          disabled={!selectedBrandId}
        >
          بعدی
        </button>
      </div>
    </div>
  );
};

export default BrandSelector;
