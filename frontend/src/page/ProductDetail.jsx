// src/pages/ProductDetail.jsx
import React, { useState, useEffect, useRef } from "react";
import { useParams } from "react-router-dom";
import axios from "../utils/axiosInstance";
import { formatPrice } from "../utils/formatPrice";
import InfoRow from "../components/microComponnet/InfoRow"; // Corrected typo in component name
import PriceTrendChart from "../components/microComponnet/PriceTrendChart"; // Corrected typo
import OfferAccordion from "../components/OfferAccordion";
import { Tag, BadgePercent, ShoppingCart, ListOrdered } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { AlertCircle } from "lucide-react"; // Added for error icon

function ProductDetail() {
  const { id } = useParams();
  const [torobUrl, setTorobUrl] = useState("");
  const [loadingSubmit, setLoadingSubmit] = useState(false);
  const [offers, setOffers] = useState([]);
  const socketRef = useRef(null);

  // Fetch product data
  const fetchProduct = async () => {
    const res = await axios.get(`/products/${id}/`);
    return res.data;
  };

  const {
    data: product,
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: ["product", id],
    queryFn: fetchProduct,
    enabled: !!id,
    retry: 1,
    staleTime: 1000 * 60 * 5, // Added stale time for better caching
  });

  // Map candidates to offers when product loads
  useEffect(() => {
    if (product?.candidates) {
      const mappedOffers = product.candidates
        .filter((cand) => (cand.final_price || cand.price) > 0)
        .map((cand) => ({
          id: cand.id,
          price: cand.final_price || cand.price,
          created_at: cand.created_at,
          source: cand.source,
          shop_name: cand.shop || cand.shop_name,
          product_name: product.name,
          url: cand.url,
        }));
      setOffers(mappedOffers);
    }
  }, [product]);

  // Handle scrape submission via WebSocket
  const handleSubmitScrape = () => {
    if (!torobUrl || !id) return;
    setLoadingSubmit(true);

    const socket = new WebSocket("ws://localhost:8000/ws/torob/");
    socketRef.current = socket;

    socket.onopen = () => {
      socket.send(
        JSON.stringify({
          product_id: Number(id),
          url: torobUrl,
        })
      );
      setTorobUrl(""); // Clear input after sending
    };

    socket.onmessage = (event) => {
      const data = JSON.parse(event.data);
      console.log("WS data:", data);

      if (data.ok && data.offer) {
        const mappedOffer = {
          id: data.offer.id,
          price: data.offer.price,
          created_at: data.offer.created_at,
          source: data.offer.source,
          shop_name: data.offer.shop_name || data.offer.shop,
          product_name: product?.name || "",
          url: data.offer.url,
        };
        setOffers((prev) => [...prev, mappedOffer]);
      }

      if (data.done) {
        console.log("✅ Scraping finished");
        socket.close();
      }

      if (data.error) {
        console.error("WebSocket Error:", data.error);
        socket.close();
      }
    };

    socket.onerror = () => {
      alert("خطا در اتصال وب‌سوکت"); // Consider using a toast notification instead of alert for better UX
      setLoadingSubmit(false);
    };

    socket.onclose = () => {
      console.log("🔌 WebSocket closed");
      setLoadingSubmit(false);
    };
  };

  // Cleanup WebSocket on unmount
  useEffect(() => {
    return () => {
      if (socketRef.current) {
        socketRef.current.close();
      }
    };
  }, []);

  if (isLoading) {
    return (
      <div className="flex justify-center items-center h-screen">
        <div className="animate-spin rounded-full h-16 w-16 border-t-4 border-blue-500 border-opacity-50"></div>
        <p className="ml-4 text-lg font-medium text-gray-700">در حال بارگذاری...</p>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="flex flex-col justify-center items-center h-screen text-red-600">
        <AlertCircle size={48} className="mb-4" />
        <p className="text-xl font-semibold">خطا در دریافت اطلاعات محصول</p>
        <p className="text-sm mt-2">{error?.message || "لطفاً دوباره تلاش کنید."}</p>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-8 max-w-7xl">
      {/* Product Header Section */}
      <div className="bg-white rounded-3xl shadow-lg p-6 mb-8">
        <div className="flex flex-col lg:flex-row gap-8">
          <div className="lg:w-1/3 flex justify-center items-center">
            <img
              src={product.image_url}
              alt={product.name}
              className="w-full max-h-96 object-contain rounded-2xl shadow-md transition-transform duration-300 hover:scale-105"
              onError={(e) => {
                e.target.onerror = null;
                e.target.src = "/fallback-image.png";
              }}
            />
          </div>
          <div className="lg:w-1/3 space-y-6">
            <h2 className="text-3xl font-bold text-gray-900">{product.name}</h2>
            <InfoRow icon={<Tag className="text-blue-500" />} label="قیمت اصلی:">
              <span
                className={`${
                  product.price < product.regular_price
                    ? "line-through text-gray-500"
                    : "font-bold text-gray-900"
                }`}
              >
                {formatPrice(product.regular_price)} تومان
              </span>
            </InfoRow>
            <InfoRow icon={<BadgePercent className="text-green-500" />} label="قیمت فروش:">
              <div className="flex items-center gap-3">
                <span className="font-bold text-green-700 text-xl">
                  {formatPrice(product.price)} تومان
                </span>
                {product.price < product.regular_price && (
                  <span className="bg-red-200 text-red-800 text-sm font-semibold px-3 py-1 rounded-full">
                    {Math.round(
                      ((product.regular_price - product.price) / product.regular_price) * 100
                    )}
                    % تخفیف
                  </span>
                )}
              </div>
            </InfoRow>
            <InfoRow icon={<ShoppingCart className="text-purple-500" />} label="وضعیت:">
              <span
                className={`px-4 py-1 rounded-full font-semibold text-sm ${
                  product.stock_status === "instock"
                    ? "bg-green-200 text-green-800"
                    : "bg-red-200 text-red-800"
                }`}
              >
                {product.stock_status === "instock" ? "موجود" : "ناموجود"}
              </span>
            </InfoRow>
            <InfoRow icon={<ListOrdered className="text-orange-500" />} label="تعداد پیشنهادها:">
              <span className="font-bold text-gray-900">{offers.length} مورد</span>
            </InfoRow>
          </div>
          <div className="lg:w-1/3 hidden lg:block">
            <PriceTrendChart offers={offers} />
          </div>
        </div>
      </div>

      {/* Scrape Input Section */}
      <div className="bg-white rounded-3xl shadow-lg p-6 mb-8">
        <h3 className="text-2xl font-semibold mb-6 text-gray-900">ثبت لینک ترب</h3>
        <div className="flex flex-col md:flex-row gap-4">
          <input
            type="url"
            placeholder="لینک محصول از ترب را وارد کنید"
            value={torobUrl}
            onChange={(e) => setTorobUrl(e.target.value)}
            className="flex-grow border border-gray-300 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-shadow duration-200 hover:shadow-md"
          />
          <button
            onClick={handleSubmitScrape}
            disabled={loadingSubmit || !torobUrl}
            className={`bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700 text-white font-semibold py-3 px-6 rounded-xl transition-all duration-300 ${
              loadingSubmit ? "opacity-70 cursor-not-allowed" : "shadow-md hover:shadow-lg"
            }`}
          >
            {loadingSubmit ? "در حال پردازش..." : "ارسال و دریافت پیشنهادها"}
          </button>
        </div>
      </div>

      {/* Offers List Section */}
      <div className="bg-white rounded-3xl shadow-lg p-6 overflow-hidden">
        <h3 className="text-2xl font-semibold mb-6 text-gray-900">لیست پیشنهادها</h3>
        <OfferAccordion offers={offers} />
      </div>

      {/* Mobile Price Chart */}
      <div className="lg:hidden mt-8 bg-white rounded-3xl shadow-lg p-6">
        <h3 className="text-2xl font-semibold mb-4 text-gray-900">نمودار روند قیمت</h3>
        <PriceTrendChart offers={offers} />
      </div>
    </div>
  );
}

export default ProductDetail;