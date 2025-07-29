import React, { useEffect, useState } from "react";
import axios from "axios";
import BrandSelector from "../components/BrandSelector";
import ProductEditor from "../components/ProductEditor";
import PriceListPreview from "../components/PriceListPreview";

const PAGE_SIZE = 10; // اندازه صفحه API

const CreatePriceListPage = () => {
  const [brands, setBrands] = useState([]);
  const [selectedBrandId, setSelectedBrandId] = useState(null);

  const [products, setProducts] = useState([]);
  const [editedProducts, setEditedProducts] = useState([]);

  const [currentStep, setCurrentStep] = useState(1);
  const [loadingProducts, setLoadingProducts] = useState(false);

  // دریافت لیست برندها (یک بار)
  useEffect(() => {
    axios
      .get("http://localhost:8000/api/brands/")
      .then((res) => setBrands(res.data))
      .catch((err) => console.error("خطا در دریافت برندها:", err));
  }, []);

  // گرفتن همه صفحات محصولات یک برند
  const fetchAllProducts = async (brandId) => {
    let allProducts = [];
    let page = 1;
    let hasMore = true;

    try {
      setLoadingProducts(true);

      while (hasMore) {
        const res = await axios.get(
          `http://localhost:8000/api/brands/${brandId}?page=${page}`
        );

        const pageProducts = res.data.results.results;
        console.log(pageProducts)

        allProducts = [...allProducts, ...pageProducts];

        hasMore = res.data.next !== null; // اگر صفحه بعد هست ادامه بده، وگرنه توقف کن
        page++;
      }

      setProducts(allProducts);
      setEditedProducts(allProducts);
    } catch (error) {
      console.error("خطا در دریافت محصولات:", error);
    } finally {
      setLoadingProducts(false);
    }
  };

  // هر بار برند انتخاب شد و مرحله ۲ رسید، محصولات را بگیر
  useEffect(() => {
    if (selectedBrandId && currentStep === 2) {
      fetchAllProducts(selectedBrandId);
    }
  }, [selectedBrandId, currentStep]);

  const renderStepContent = () => {
    switch (currentStep) {
      case 1:
        return (
          <BrandSelector
            brands={brands}
            selectedBrandId={selectedBrandId}
            setSelectedBrandId={setSelectedBrandId}
            setCurrentStep={setCurrentStep}
          />
        );

      case 2:
        if (loadingProducts) {
          return (
            <div className="text-center py-10 text-gray-600">
              در حال بارگذاری محصولات...
            </div>
          );
        }
        return (
          <ProductEditor
            editedProducts={editedProducts}
            setEditedProducts={setEditedProducts}
            setCurrentStep={setCurrentStep}
          />
        );

      case 3:
        return (
          <PriceListPreview
            editedProducts={editedProducts}
            brandId={selectedBrandId}
            setCurrentStep={setCurrentStep}
          />
        );

      default:
        return null;
    }
  };

  return (
    <div className="max-w-5xl mx-auto p-4">
      <h1 className="text-2xl font-bold mb-6 text-right">
        ایجاد لیست قیمت شرکت
      </h1>

      <ul className="steps steps-vertical lg:steps-horizontal w-full mb-6">
        <li className={`step ${currentStep >= 1 ? "step-primary" : ""}`}>
          انتخاب برند
        </li>
        <li className={`step ${currentStep >= 2 ? "step-primary" : ""}`}>
          ویرایش قیمت‌ها
        </li>
        <li className={`step ${currentStep >= 3 ? "step-primary" : ""}`}>
          پیش‌نمایش و ثبت
        </li>
      </ul>

      {renderStepContent()}
    </div>
  );
};

export default CreatePriceListPage;
