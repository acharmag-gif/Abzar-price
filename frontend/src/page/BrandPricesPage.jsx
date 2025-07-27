import React, { useEffect, useState } from "react";
import BrandList from "../components/microComponnet/BrandList"; // کامپوننت انتخاب برند
import PriceListSelector from "../components/microComponnet/PriceListSelector"; // انتخاب لیست قیمت
import ProductTable from "../components/ProductTable"; // جدول محصولات (همونی که داری)
import LoadingSpinner from "../components/microComponnet/LoadingSpinner"; // لودینگ ساده
import { formatPrice } from "../utils/formatPrice";

const BASE_URL = "http://localhost:8000/api";

export default function BrandPricesPage() {
  const [brands, setBrands] = useState([]);
  const [selectedBrand, setSelectedBrand] = useState(null);

  const [priceLists, setPriceLists] = useState([]);
  const [selectedPriceList, setSelectedPriceList] = useState(null);

  const [priceItems, setPriceItems] = useState([]);
  const [loading, setLoading] = useState(false);

  // دریافت برندها
  useEffect(() => {
    fetch(`${BASE_URL}/brands/`)
      .then((res) => res.json())
      .then(setBrands)
      .catch(() => setBrands([]));
  }, []);

  // وقتی برند انتخاب شد، لیست قیمت‌ها رو بگیر
  useEffect(() => {
    if (!selectedBrand) {
      setPriceLists([]);
      setSelectedPriceList(null);
      setPriceItems([]);
      return;
    }

    setLoading(true);
    fetch(`${BASE_URL}/company-price-lists/?brand=${selectedBrand.id}`)
      .then((res) => res.json())
      .then((data) => {
        setPriceLists(data);
        setSelectedPriceList(null);
        setPriceItems([]);
      })
      .catch(() => {
        setPriceLists([]);
        setSelectedPriceList(null);
        setPriceItems([]);
      })
      .finally(() => setLoading(false));
  }, [selectedBrand]);

  // وقتی لیست قیمت انتخاب شد، آیتم‌ها رو بگیر
  useEffect(() => {
    if (!selectedPriceList) {
      setPriceItems([]);
      return;
    }
    setLoading(true);
    fetch(`${BASE_URL}/company-price-lists/${selectedPriceList.id}/items/`)
      .then((res) => res.json())
      .then(setPriceItems)
      .catch(() => setPriceItems([]))
      .finally(() => setLoading(false));
  }, [selectedPriceList]);

  // ستون‌های جدول طبق ساختار دیتا (اجباری نیست همه ستون باشه)
  const columns = [
    {
      header: "نام محصول",
      accessor: "product.name",
      render: (item) => item.product?.name || "",
      className: "text-right",
    },
    {
      header: "تعداد در کارتن",
      accessor: "units_per_carton",
      className: "text-center",
    },
    {
      header: "قیمت شرکت",
      accessor: "company_price",
      render: (item) => formatPrice(item.company_price),
      className: "text-left",
    },
  ];

  return (
    <div className="p-4 max-w-6xl mx-auto">
      <h1 className="text-2xl font-bold mb-4">برندها</h1>

      <BrandList
        brands={brands}
        selectedBrand={selectedBrand}
        onSelect={setSelectedBrand}
      />

      {selectedBrand && (
        <>
          <h2 className="text-xl mt-6 mb-2">
            لیست قیمت‌ها برای {selectedBrand.name}
          </h2>

          <PriceListSelector
            priceLists={priceLists}
            selectedPriceList={selectedPriceList}
            onSelect={setSelectedPriceList}
          />
        </>
      )}

      {loading && <LoadingSpinner />}

      {selectedPriceList && !loading && (
        <>
          <h3 className="text-lg mt-6 mb-2">
            محصولات لیست {selectedPriceList.name}
          </h3>
          <ProductTable products={priceItems} columns={columns} />
        </>
      )}
    </div>
  );
}
