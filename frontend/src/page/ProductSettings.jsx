import React, { useState, useEffect, useRef } from "react";
import axios from "axios";
import { useSearchParams } from "react-router-dom";
import ProductTable from "../components/ProductTable";
import ProductEditModal from "../components/ProductEditModal";

export default function ProductSettings() {
  const [products, setProducts] = useState([]);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [error, setError] = useState(null);
  const [pagination, setPagination] = useState({
    hasNext: false,
    hasPrevious: false,
  });

  const [searchParams, setSearchParams] = useSearchParams();
  const page = parseInt(searchParams.get("page") || "1", 10);

  const modalRef = useRef(null);
  const contentRef = useRef(null);

  // تابع خواندن محصولات
  const fetchProducts = () => {
    setError(null);
    axios
      .get(`http://localhost:8000/api/all-products/?page=${page}`)
      .then(({ data }) => {
        setProducts(data.results || []);
        setPagination({ hasNext: !!data.next, hasPrevious: !!data.previous });
        // اسکرول به بالای div جدول
        contentRef.current?.scrollTo({ top: 0, behavior: "smooth" });
      })
      .catch(() => {
        setError("خطا در دریافت اطلاعات محصولات");
      });
  };

  // اجرا در بار اول و وقتی صفحه تغییر کرد
  useEffect(() => {
    fetchProducts();
  }, [page]);

  // باز کردن مودال
  const openModal = (product) => {
    setSelectedProduct(product);
    modalRef.current?.showModal();
  };

  // بستن مودال و رفرش داده‌ها
  const closeModal = () => {
    modalRef.current?.close();
    setSelectedProduct(null);
    fetchProducts(); // مهم: داده‌ها را دوباره بخوان
  };

  // تغییر صفحه
  const goToPage = (newPage) => {
    if (newPage >= 1) setSearchParams({ page: newPage });
  };

  return (
    <>
      {error && <div className="text-red-500">{error}</div>}
      <div className="w-full flex justify-center items-center pt-10">
        <div className="w-7/8 h-40 bg-white rounded-3xl shadow-md">
          <input
            type="text"
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="جستجو..."
            className="hidden sm:block bg-gray-100 rounded-md py-2 px-4 outline-none placeholder-gray-500 focus:ring-2 focus:ring-blue-400 transition
          w-48 md:w-80"
          />
        </div>
      </div>
      <div ref={contentRef} className="overflow-y-auto h-[80vh] no-scrollbar">
        <ProductTable products={products} onEdit={openModal} />
      </div>

      <div className="join my-4 flex justify-center">
        <button
          className="join-item btn"
          disabled={!pagination.hasPrevious}
          onClick={() => goToPage(page - 1)}
          aria-label="صفحه قبل"
        >
          «
        </button>
        <button className="join-item btn" disabled>
          صفحه {page}
        </button>
        <button
          className="join-item btn"
          disabled={!pagination.hasNext}
          onClick={() => goToPage(page + 1)}
          aria-label="صفحه بعد"
        >
          »
        </button>
      </div>

      {selectedProduct && (
        <ProductEditModal
          ref={modalRef}
          product={selectedProduct}
          onClose={closeModal}
        />
      )}

      {/* استایل حذف اسکرول بار افقی */}
      <style>{`
        .no-scrollbar::-webkit-scrollbar {
          display: none;
        }
        .no-scrollbar {
          -ms-overflow-style: none;
          scrollbar-width: none;
        }
      `}</style>
    </>
  );
}
