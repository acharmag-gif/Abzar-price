import React, { useState } from "react";
import { useParams } from "react-router-dom";
import axios from "../utils/axiosInstance";
import moment from "jalali-moment";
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

  // react-query برای دریافت محصول و سایت‌های مرتبط
  const fetchProduct = async () => {
    const res = await axios.get(`/products/${id}/`);
    return res.data;
  };

  const fetchRelatedSites = async (sku) => {
    if (!sku) return [];
    const res = await axios.get(`/reference-products/${sku}/`);
    return res.data.related_products || [];
  };

  const {
    data: product,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["product", id],
    queryFn: fetchProduct,
    enabled: !!id,
    retry: 1,
  });

  const {
    data: relatedSites = [],
    isLoading: loadingSites,
    refetch: refetchSites,
  } = useQuery({
    queryKey: ["relatedSites", product?.sku],
    queryFn: () => fetchRelatedSites(product?.sku),
    enabled: !!product?.sku,
    retry: 1,
  });

  // محاسبه آفرها و آخرین آفر
  const offers = (product?.offers || []).map((offer) => ({
    price: offer.price,
    date: offer.created_at,
  }));

  const latestOffer = offers.length > 0 ? offers[offers.length - 1] : null;

  const formattedDate = latestOffer
    ? moment(latestOffer.date).locale("fa").format("YYYY/MM/DD HH:mm")
    : "نامشخص";

  // ارسال لینک به سرور
  const handleSubmitScrape = async () => {
    if (!torobUrl || !id) return;
    setLoadingSubmit(true);
    const isTorobLink = torobUrl.includes("https://torob.com/");
    const apiEndpoint = isTorobLink ? "/scrapetorob/" : "/scrape/";

    try {
      await axios.post(apiEndpoint, {
        product_id: Number(id),
        url: torobUrl,
      });

      alert("درخواست ثبت شد!");
      setTorobUrl("");
      // دریافت مجدد اطلاعات محصول و سایت‌ها
      await refetch();
      await refetchSites();
    } catch (error) {
      alert("خطا در ثبت لینک");
      console.error(error);
    } finally {
      setLoadingSubmit(false);
    }
  };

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

            <InfoRow icon={<ListOrdered />} label="تعداد لیست قیمت:">
              <span className="font-medium">{offers.length} مورد</span>
            </InfoRow>
          </div>
        </div>

        <div className="w-full lg:w-2/5 rounded-3xl shadow-sm bg-white hidden lg:block">
          <PriceTrendChart offers={offers} />
        </div>
      </div>

      <div>
        <div className="flex gap-6">
          <div className="w-full lg:w-4/7 gap-4 mt-6 p-4 bg-white rounded-3xl">
            <div className="hidden lg:block w-full h-52 rounded-3xl shadow-sm bg-white p-6 top-24">
              <h3 className="text-lg font-semibold mb-4 text-gray-800">استخراج</h3>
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
                {loadingSubmit ? "در حال ارسال..." : "ارسال به اسکرپر ترب"}
              </button>
            </div>
            <div className="offers-list w-full gap-4 mt-6 p-4 bg-white rounded-3xl overflow-auto">
              <OfferAccordion offers={product.offers || []} />
            </div>
          </div>
          <div className="w-full lg:w-2/5 mt-10 p-6 rounded-3xl shadow-sm bg-white hidden lg:block">
            <h3 className="text-xl font-bold text-gray-800 mb-5 border-b pb-2">
              سایت‌های دارای این محصول
            </h3>

            {loadingSites ? (
              <p className="text-gray-500 text-sm">در حال دریافت اطلاعات...</p>
            ) : relatedSites.length === 0 ? (
              <p className="text-gray-400 text-sm italic">
                سایتی برای این محصول یافت نشد.
              </p>
            ) : (
              <div className="space-y-4 max-h-[300px] overflow-y-auto pr-2">
                {relatedSites.map((item) => (
                  <a
                    key={item.id}
                    href={item.permalink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between border border-gray-100 hover:border-blue-400 transition rounded-xl p-3 shadow-sm"
                  >
                    <div className="flex flex-col">
                      <span className="text-sm font-medium text-gray-800">
                        {item.site_name || "بدون نام سایت"}
                      </span>
                      <span className="text-xs text-gray-500 mt-1">
                        {item.stock_status === "instock" ? "موجود" : "ناموجود"}
                      </span>
                    </div>

                    <div className="text-sm font-semibold text-green-600 whitespace-nowrap">
                      {formatPrice(item.price || item.sale_price || 0)} تومان
                    </div>
                  </a>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default ProductDetail;
