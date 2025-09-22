// src/pages/ProductDetail.jsx
import React, { useState, useEffect, useRef } from "react";
import { useParams } from "react-router-dom";
import axios from "../utils/axiosInstance";
import { formatPrice } from "../utils/formatPrice";
import InfoRow from "../components/microComponnet/InfoRow";
import PriceTrendChart from "../components/microComponnet/PriceTrendChart";
import OfferAccordion from "../components/OfferAccordion";
import { Tag, BadgePercent, ShoppingCart, ListOrdered } from "lucide-react";
import { useQuery } from "@tanstack/react-query";

function ProductDetail() {
  const { id } = useParams();
  const [torobUrl, setTorobUrl] = useState("");
  const [loadingSubmit, setLoadingSubmit] = useState(false);
  const [offers, setOffers] = useState([]); // پیشنهادها
  const socketRef = useRef(null); // برای مدیریت کانکشن

  // دریافت محصول اولیه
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
  });

  // پر کردن پیشنهادها وقتی محصول لود شد
  useEffect(() => {
    if (product?.candidates) {
      const mapped = product.candidates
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
      setOffers(mapped);
    }
  }, [product]);

  // اسکرپ → وب‌سوکت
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
      setTorobUrl("");
    };

    socket.onmessage = (event) => {
      const data = JSON.parse(event.data);
      console.log("WS data:", data);

      if (data.ok && data.offer) {
        // مپ به فرمت استاندارد
        const mapped = {
          id: data.offer.id,
          price: data.offer.price,
          created_at: data.offer.created_at,
          source: data.offer.source,
          shop_name: data.offer.shop_name || data.offer.shop,
          product_name: product?.name || "",
          url: data.offer.url,
        };

        // 🔄 یکی‌یکی اضافه کن
        setOffers((prev) => [...prev, mapped]);
      }

      if (data.done) {
        console.log("✅ Scraping finished");
        socket.close(); // 👈 بعد از اتمام، کانکشن بسته بشه
      }

      if (data.error) {
        console.error("WebSocket Error:", data.error);
        socket.close();
      }
    };

    socket.onerror = () => {
      alert("خطا در اتصال وب‌سوکت");
      setLoadingSubmit(false);
    };

    socket.onclose = () => {
      console.log("🔌 WebSocket closed");
      setLoadingSubmit(false);
    };
  };

  // کانکشن پاک بشه وقتی کاربر صفحه رو ترک کنه
  useEffect(() => {
    return () => {
      if (socketRef.current) {
        socketRef.current.close();
      }
    };
  }, []);

  if (isLoading)
    return (
      <div className="text-center py-20 text-gray-500 text-lg font-medium">
        در حال بارگذاری...
      </div>
    );

  if (isError)
    return (
      <div className="text-center text-red-600 py-20 text-lg font-medium">
        خطا در دریافت اطلاعات محصول
        <br />
        {error?.message || ""}
      </div>
    );

  return (
    <div className="w-full font-sans">
      {/* بخش محصول */}
      <div className="flex flex-col lg:flex-row gap-6 justify-center pt-10 px-4">
        <div className="w-full lg:w-4/7 rounded-3xl shadow bg-white p-6 flex flex-col lg:flex-row gap-6">
          <div className="w-full lg:w-2/5 flex justify-center items-center">
            <img
              src={product.image_url}
              alt={product.name}
              className="w-full max-h-80 object-contain rounded-2xl"
              onError={(e) => {
                e.target.onerror = null;
                e.target.src = "/fallback-image.png";
              }}
            />
          </div>

          <div className="w-full lg:w-3/5 space-y-4">
            <h2 className="text-2xl font-bold text-gray-800">{product.name}</h2>

            <InfoRow icon={<Tag />} label="قیمت اصلی:">
              <span
                className={
                  product.price < product.regular_price
                    ? "line-through text-gray-400"
                    : "font-semibold"
                }
              >
                {formatPrice(product.regular_price)} تومان
              </span>
            </InfoRow>

            <InfoRow icon={<BadgePercent />} label="قیمت فروش:">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-green-600">
                  {formatPrice(product.price)} تومان
                </span>
                {product.price < product.regular_price && (
                  <span className="bg-red-100 text-red-800 text-xs px-2 py-0.5 rounded">
                    {Math.round(
                      ((product.regular_price - product.price) /
                        product.regular_price) *
                        100
                    )}
                    ٪ تخفیف
                  </span>
                )}
              </div>
            </InfoRow>

            <InfoRow icon={<ShoppingCart />} label="وضعیت:">
              <span
                className={`text-sm px-3 py-1 rounded-full font-medium ${
                  product.stock_status === "instock"
                    ? "bg-green-100 text-green-800"
                    : "bg-red-100 text-red-800"
                }`}
              >
                {product.stock_status === "instock" ? "موجود" : "ناموجود"}
              </span>
            </InfoRow>

            <InfoRow icon={<ListOrdered />} label="تعداد پیشنهاد:">
              <span className="font-medium">{offers.length} مورد</span>
            </InfoRow>
          </div>
        </div>

        {/* نمودار */}
        <div className="w-full lg:w-2/5 rounded-3xl shadow-sm bg-white hidden lg:block">
          <PriceTrendChart offers={offers} />
        </div>
      </div>

      {/* بخش ثبت لینک */}
      <div className="w-full gap-4 mt-6 p-4 bg-white rounded-3xl">
        <h3 className="text-lg font-semibold mb-4 text-gray-800">ثبت لینک</h3>
        <input
          type="text"
          placeholder="لینک محصول را وارد کنید"
          value={torobUrl}
          onChange={(e) => setTorobUrl(e.target.value)}
          className="w-full border border-gray-300 rounded-lg px-3 py-2 mb-4 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        <button
          onClick={handleSubmitScrape}
          disabled={loadingSubmit || !torobUrl}
          className={`w-full bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium py-2 px-4 rounded ${
            loadingSubmit ? "opacity-50 cursor-not-allowed" : ""
          }`}
        >
          {loadingSubmit ? "در حال دریافت..." : "ارسال و دریافت لحظه‌ای"}
        </button>
      </div>

      {/* لیست پیشنهادها */}
      <div className="offers-list w-full gap-4 mt-6 p-4 bg-white rounded-3xl overflow-auto">
        <OfferAccordion offers={offers} />
      </div>
    </div>
  );
}

export default ProductDetail;
