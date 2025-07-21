import React, { useState, useEffect, useRef, useCallback } from "react";
import axios from "axios";
import { useSearchParams } from "react-router-dom";
import ProductTable from "../components/ProductTable";
import ProductEditModal from "../components/ProductEditModal";

export default function Products() {
  const [products, setProducts] = useState([]);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [error, setError] = useState(null);
  const [searchText, setSearchText] = useState("");
  const [pagination, setPagination] = useState({
    hasNext: false,
    hasPrevious: false,
  });
  const [loading, setLoading] = useState(false);
  const prevSearchTextRef = useRef("");

  const [searchParams, setSearchParams] = useSearchParams();
  const page = parseInt(searchParams.get("page") || "1", 10);

  const modalRef = useRef(null);
  const cancelTokenRef = useRef(null);

  const fetchProducts = useCallback(() => {
    if (cancelTokenRef.current) {
      cancelTokenRef.current.cancel("Operation canceled due to new request.");
    }
    cancelTokenRef.current = axios.CancelToken.source();

    setError(null);
    setLoading(true);

    const trimmedSearch = searchText.trim();
    let url = `http://localhost:8000/api/all-products/?page=${page}`;

    if (trimmedSearch.length >= 2) {
      url += `&search=${encodeURIComponent(trimmedSearch)}`;
    }

    axios
      .get(url, { cancelToken: cancelTokenRef.current.token })
      .then(({ data }) => {
        setProducts(data.results || []);
        setPagination({ hasNext: !!data.next, hasPrevious: !!data.previous });
        setLoading(false);
      })
      .catch((error) => {
        if (axios.isCancel(error)) {
          return;
        }
        setError("نتیجه‌ای یافت نشد");
        setProducts([]);
        setPagination({ hasNext: false, hasPrevious: false });
        setLoading(false);
      });
  }, [page, searchText]);

  useEffect(() => {
    if (searchText.trim() !== prevSearchTextRef.current.trim()) {
      prevSearchTextRef.current = searchText;
      if (page !== 1) {
        setSearchParams({
          page: "1",
          ...(searchText.trim() && { search: searchText.trim() }),
        });
      }
    }
  }, [searchText, page, setSearchParams]);

  useEffect(() => {
    const delayDebounce = setTimeout(() => {
      fetchProducts();
    }, 300);

    return () => {
      clearTimeout(delayDebounce);
      if (cancelTokenRef.current) {
        cancelTokenRef.current.cancel("Cleanup on unmount");
      }
    };
  }, [fetchProducts]);

  const openModal = (product) => {
    setSelectedProduct(product);
    modalRef.current?.showModal();
  };

  const closeModal = () => {
    modalRef.current?.close();
    setSelectedProduct(null);
    fetchProducts();
  };

  const goToPage = (newPage) => {
    if (newPage >= 1) {
      setSearchParams({
        page: newPage.toString(),
        ...(searchText.trim() && { search: searchText.trim() }),
      });
    }
  };

  return (
    <div className="w-full h-screen flex flex-col px-4 py-6 gap-4">
      {/* فیلتر جستجو */}
      <div className="w-full flex justify-center">
        <div className="bg-white rounded-3xl shadow-md p-4 w-7/8">
          <input
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="جستجو..."
            className="w-full bg-gray-100 rounded-md py-2 px-4 outline-none placeholder-gray-500 focus:ring-2 focus:ring-blue-400 transition"
          />
        </div>
      </div>

      <div className="flex-1 overflow-hidden">
        <div className="no-scrollbar bg-white rounded-xl shadow-md w-full h-full overflow-y-auto p-4 scrollbar-thin scrollbar-thumb-gray-400 scrollbar-track-gray-100">
          {loading ? (
            <div className="text-center py-20 text-gray-500">
              در حال بارگذاری...
            </div>
          ) : error ? (
            <div className="text-center text-red-500 py-20">{error}</div>
          ) : (
            <ProductTable products={products} onEdit={openModal} />
          )}
        </div>
      </div>

      {/* صفحه‌بندی */}
      <div className="join my-2 flex justify-center">
        <button
          className="join-item btn"
          disabled={!pagination.hasPrevious || loading}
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
          disabled={!pagination.hasNext || loading}
          onClick={() => goToPage(page + 1)}
          aria-label="صفحه بعد"
        >
          »
        </button>
      </div>

      {/* مودال ویرایش */}
      {selectedProduct && (
        <ProductEditModal
          ref={modalRef}
          product={selectedProduct}
          onClose={closeModal}
        />
      )}
    </div>
  );
}
