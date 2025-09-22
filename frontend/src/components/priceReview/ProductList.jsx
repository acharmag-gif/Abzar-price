import { useQuery } from "@tanstack/react-query";
import { fetchProducts } from "./api";
import ProductCandidates from "./ProductCandidates";
import { motion } from "framer-motion"; // Added for animations

export default function ProductList({
  q = "",
  status = "pending",
  selectedSite = "",
  selectedCoworker = "",
}) {
  const { data, isLoading } = useQuery({
    queryKey: ["products", q, status, selectedSite, selectedCoworker],
    queryFn: () =>
      fetchProducts({
        page: 1,
        limit: 10,
        q,
        status,
        site: selectedSite,
        coworker: selectedCoworker,
      }),
    keepPreviousData: true, // Keep previous data while fetching new data
  });

  if (isLoading) {
    return (
      <div className="flex justify-center items-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-t-4 border-blue-500 border-opacity-50"></div>
        <p className="ml-4 text-lg font-medium text-gray-700 dark:text-gray-200">
          در حال بارگذاری محصولات...
        </p>
      </div>
    );
  }

  if (!data || !data.results || data.results.length === 0) {
    return (
      <div className="text-center py-12 text-gray-500 dark:text-gray-400 text-lg font-medium">
        محصولی پیدا نشد. لطفاً فیلترها را تنظیم کنید.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
      {data.results.map((item, index) => (
        <motion.div
          key={item.product.id}
          className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-6 transition-all duration-300 hover:shadow-xl hover:-translate-y-1"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: index * 0.1 }}
        >
          <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-2 line-clamp-2">
            {item.product.name}
          </h3>
          <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
            شناسه: {item.product.id} | سایت: {item.product.site_name}
          </p>
          <div className="mt-4">
            <ProductCandidates
              productId={item.product.id}
              candidates={item.candidates}
            />
          </div>
        </motion.div>
      ))}
    </div>
  );
}