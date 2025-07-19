import React, { useEffect, useState, useMemo, useCallback } from "react";
import axios from "axios";
import { useSearchParams } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import Product_card from "../components/Product_card";
import { ChevronLeft, ChevronRight } from "lucide-react";

export default function ProductPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);
  const [hasNext, setHasNext] = useState(false);
  const [hasPrevious, setHasPrevious] = useState(false);
  const [error, setError] = useState(null);

  const pageParam = parseInt(searchParams.get("page")) || 1;
  const [page, setPage] = useState(pageParam);

  // Scroll to top on initial load
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  // Memoize URL construction
  const buildUrl = useMemo(() => {
    const params = new URLSearchParams();
    ["brand", "category", "min_price", "max_price", "in_stock"].forEach((key) => {
      const val = searchParams.get(key);
      if (val) params.append(key, val);
    });
    params.set("page", page);
    return `http://localhost:8000/api/all-products/?${params.toString()}`;
  }, [page, searchParams]);

  // Memoize fetchData
  const fetchData = useCallback(() => {
    setLoading(true);
    setError(null);
    axios
      .get(buildUrl)
      .then((res) => {
        setProducts(res.data.results);
        setTotal(res.data.count);
        setHasNext(!!res.data.next);
        setHasPrevious(!!res.data.previous);
      })
      .catch((err) => {
        console.error(err);
        setError("Failed to load products. Please try again.");
      })
      .finally(() => setLoading(false));
  }, [buildUrl]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Handle page change with scroll to top
  const handlePageChange = useCallback(
    (newPage) => {
      if (newPage < 1) return;
      const newParams = new URLSearchParams(searchParams);
      newParams.set("page", newPage);
      setSearchParams(newParams);
      // Scroll to top immediately after page change
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [searchParams, setSearchParams]
  );

  // Animation variants for product cards
  const cardVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: (i) => ({
      opacity: 1,
      y: 0,
      transition: { delay: i * 0.1, duration: 0.3 },
    }),
    exit: { opacity: 0, y: -20, transition: { duration: 0.2 } },
  };

  // Animation variants for filter sidebar
  const sidebarVariants = {
    hidden: { x: -100, opacity: 0 },
    visible: { x: 0, opacity: 1, transition: { duration: 0.5 } },
  };

  return (
    <div className="p-4 max-w-[1280px] mx-auto">
      <div className="flex flex-col lg:flex-row gap-4">
        {/* Filter Sidebar */}
        <motion.aside
          className="lg:w-1/4 bg-white p-6 rounded-xl shadow-md sticky top-6 h-fit"
          variants={sidebarVariants}
          initial="hidden"
          animate="visible"
        >
          <h2 className="text-xl font-semibold mb-4">فیلترها</h2>
          <div className="flex flex-col gap-4 text-gray-600 text-sm">
            <span>فیلتر برند، قیمت و دسته‌بندی...</span>
          </div>
        </motion.aside>

        {/* Main Content */}
        <main className="flex-1">
          {error && (
            <div className="p-4 mb-4 bg-red-100 text-red-700 rounded-xl">
              {error}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
            <AnimatePresence>
              {loading
                ? Array.from({ length: 8 }).map((_, i) => (
                    <motion.div
                      key={`skeleton-${i}`}
                      className="w-full h-64 bg-gray-100 rounded-2xl"
                      initial={{ opacity: 0.5, scale: 0.98 }}
                      animate={{
                        opacity: 1,
                        scale: 1,
                        transition: { repeat: Infinity, duration: 1 },
                      }}
                    />
                  ))
                : products.map((product, index) => (
                    <motion.div
                      key={product.id}
                      variants={cardVariants}
                      initial="hidden"
                      animate="visible"
                      exit="exit"
                      custom={index}
                    >
                      <Product_card {...product} />
                    </motion.div>
                  ))}
            </AnimatePresence>
          </div>

          {/* Pagination */}
          {!loading && (
            <div className="flex justify-between items-center mt-10 px-2">
              <span className="text-sm text-gray-500 font-medium">
                مجموع: {total.toLocaleString()} محصول
              </span>
              <div className="flex items-center gap-4">
                <motion.button
                  onClick={() => handlePageChange(page - 1)}
                  disabled={!hasPrevious}
                  className={`p-2 rounded-full border transition ${
                    hasPrevious
                      ? "hover:bg-gray-100 text-gray-700"
                      : "opacity-30 cursor-not-allowed"
                  }`}
                  aria-label="صفحه قبلی"
                  whileHover={hasPrevious ? { scale: 1.1 } : {}}
                  whileTap={hasPrevious ? { scale: 0.9 } : {}}
                >
                  <ChevronLeft size={20} />
                </motion.button>
                <span className="text-gray-700 text-sm">صفحه {page}</span>
                <motion.button
                  onClick={() => handlePageChange(page + 1)}
                  disabled={!hasNext}
                  className={`p-2 rounded-full border transition ${
                    hasNext
                      ? "hover:bg-gray-100 text-gray-700"
                      : "opacity-30 cursor-not-allowed"
                  }`}
                  aria-label="صفحه بعدی"
                  whileHover={hasNext ? { scale: 1.1 } : {}}
                  whileTap={hasNext ? { scale: 0.9 } : {}}
                >
                  <ChevronRight size={20} />
                </motion.button>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}