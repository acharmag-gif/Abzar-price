import React, { useState, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import toast, { Toaster } from "react-hot-toast";
import axios from "../utils/axiosInstance";
import SearchBar from "../components/vendor/SearchBar";
import VendorList from "../components/vendor/VendorList";
import VendorPriceList from "../components/vendor/VendorPriceList";
import { PlusCircle } from "lucide-react";

// API Functions
const fetchUsers = async () => {
  const res = await axios.get("/users/", { headers: { "Cache-Control": "no-cache" } });
  return res.data.filter((user) => user.role === "vendor");
};

const fetchVendorPrices = async (vendorId) => {
  const res = await axios.get(`/vendor-price-lists/`, {
    headers: { "Cache-Control": "no-cache" },
  });
  return res.data.vendor_prices;
};

const fetchProducts = async () => {
  const res = await axios.get("/vendor-price-lists/", { headers: { "Cache-Control": "no-cache" } });
  return res.data;
};

const createVendorPrice = async ({ vendorId, productId, price }) => {
  const res = await axios.post(`/vendor-prices/vendors/${vendorId}/prices/`, {
    product_id: productId,
    price,
  });
  return res.data;
};

// Create Price Modal Component
const CreatePriceModal = ({ isOpen, onClose, vendorId, products, onCreate }) => {
  const [selectedProductId, setSelectedProductId] = useState("");
  const [price, setPrice] = useState("");

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!selectedProductId || !price) {
      toast.error("لطفاً تمام فیلدها را پر کنید");
      return;
    }
    onCreate({ vendorId, productId: selectedProductId, price: parseFloat(price) });
    setSelectedProductId("");
    setPrice("");
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-xl p-6 w-full max-w-md">
        <h3 className="text-lg font-bold mb-4 text-gray-800">ایجاد قیمت جدید</h3>
        <form onSubmit={handleSubmit}>
          <div className="mb-4">
            <label className="block text-sm font-medium text-gray-700 mb-1">محصول</label>
            <select
              className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
              value={selectedProductId}
              onChange={(e) => setSelectedProductId(e.target.value)}
            >
              <option value="">انتخاب محصول</option>
              {products.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name || product.sku}
                </option>
              ))}
            </select>
          </div>
          <div className="mb-4">
            <label className="block text-sm font-medium text-gray-700 mb-1">قیمت (تومان)</label>
            <input
              type="number"
              className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="قیمت را وارد کنید"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-gray-200 rounded-lg hover:bg-gray-300 transition"
            >
              لغو
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition"
            >
              ایجاد
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// Main Component
const VendorPrices = ({ user }) => {
  const [selectedVendorId, setSelectedVendorId] = useState(null);
  const [filterText, setFilterText] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const queryClient = useQueryClient();

  const isSuperAdmin = user?.role === "superadmin";

  const { data: vendors = [], isLoading: loadingVendors, error: vendorsError } = useQuery({
    queryKey: ["vendors"],
    queryFn: fetchUsers,
    onError: () => toast.error("خطا در دریافت لیست همکاران"),
  });

  const { data: prices = [], isLoading: loadingPrices, error: pricesError } = useQuery({
    queryKey: ["vendorPrices", selectedVendorId],
    queryFn: () => fetchVendorPrices(selectedVendorId),
    enabled: !!selectedVendorId,
    onError: () => toast.error("خطا در دریافت قیمت‌ها"),
  });

  const { data: products = [], isLoading: loadingProducts } = useQuery({
    queryKey: ["products"],
    queryFn: fetchProducts,
    onError: () => toast.error("خطا در دریافت محصولات"),
  });

  const createPriceMutation = useMutation({
    mutationFn: createVendorPrice,
    onSuccess: () => {
      queryClient.invalidateQueries(["vendorPrices", selectedVendorId]);
      toast.success("قیمت با موفقیت ایجاد شد");
    },
    onError: () => toast.error("خطا در ایجاد قیمت"),
  });

  const handleSelectVendor = useCallback((vendorId) => {
    setSelectedVendorId(vendorId);
  }, []);

  const handleCreatePrice = (data) => {
    createPriceMutation.mutate(data);
  };

  return (
    <div className="min-h-screen p-4 sm:p-6 md:p-8">
      <Toaster position="top-right" />
      <div className="max-w-7xl mx-auto flex flex-col lg:flex-row gap-6">
        {/* Vendor List Section */}
        <div className="w-full lg:w-1/3 flex flex-col">
          <div className="p-6">
            <div className="flex flex-col sm:flex-row justify-between items-center gap-4">
              <div className="w-full">
                <SearchBar filterText={filterText} onFilterChange={setFilterText} />
              </div>
              {isSuperAdmin && selectedVendorId && (
                <button
                  onClick={() => setIsModalOpen(true)}
                  className="flex items-center gap-2 px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition whitespace-nowrap"
                >
                  <PlusCircle className="h-5 w-5" />
                  <span className="hidden sm:inline">ایجاد قیمت</span>
                </button>
              )}
            </div>
          </div>
          {vendorsError ? (
            <p className="text-red-500 text-center py-4">خطا در بارگذاری همکاران</p>
          ) : loadingVendors ? (
            <div className="flex justify-center items-center h-64">
              <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-blue-500"></div>
            </div>
          ) : (
            <VendorList
              vendors={vendors}
              selectedVendorId={selectedVendorId}
              onSelectVendor={handleSelectVendor}
              filterText={filterText}
            />
          )}
        </div>

        {/* Price List Section */}
        <div className="w-full lg:w-2/3">
          {pricesError ? (
            <p className="text-red-500 text-center py-4">خطا در بارگذاری قیمت‌ها</p>
          ) : selectedVendorId ? (
            <VendorPriceList prices={prices} isLoading={loadingPrices} />
          ) : (
            <div className="flex items-center justify-center h-64 text-gray-500 bg-white rounded-xl shadow-lg p-6">
              لطفاً یک همکار را از سمت چپ انتخاب کنید
            </div>
          )}
        </div>

        {/* Create Price Modal */}
        {isSuperAdmin && (
          <CreatePriceModal
            isOpen={isModalOpen}
            onClose={() => setIsModalOpen(false)}
            vendorId={selectedVendorId}
            products={products}
            onCreate={handleCreatePrice}
          />
        )}
      </div>
    </div>
  );
};

export default VendorPrices;