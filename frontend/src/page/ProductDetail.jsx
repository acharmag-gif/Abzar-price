import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import axios from "axios";
import moment from "jalali-moment";
import { formatPrice } from "../utils/formatPrice";
import InfoRow from "../components/microComponnet/InfoRow";
import PriceTrendChart from "../components/microComponnet/PriceTrendChart";
import OfferCard from "../components/OfferCard";
import {
  Tag,
  BadgePercent,
  ShoppingCart,
  ListOrdered,
  CalendarClock,
} from "lucide-react";

function ProductDetail() {
  const { id } = useParams();
  const [product, setProduct] = useState({});

  useEffect(() => {
    if (!id) return;
    axios
      .get(`http://localhost:8000/api/products/${id}/`)
      .then((res) => {
        setProduct(res.data);
        console.log(res.data);
      })
      .catch(() => {});
  }, [id]);

  // تبدیل offers به شکل مناسب برای PriceChart
  const offers = (product.offers || []).map((offer) => ({
    price: offer.price,
    date: offer.created_at,
  }));

  // آخرین آفر (پیشنهاد قیمت)
  const latestOffer = offers.length > 0 ? offers[offers.length - 1] : null;

  // متن تاریخ آخرین آفر با فرمت شمسی
  const formattedDate = latestOffer
    ? moment(latestOffer.date).locale("fa").format("YYYY/MM/DD HH:mm")
    : "نامشخص";

  return (
    <div className="w-full font-sans">
      <div className="flex flex-col lg:flex-row gap-6 justify-center pt-10 px-4 ">
        <div className="w-full lg:w-4/7 rounded-3xl shadow bg-white p-6 flex flex-col lg:flex-row gap-6">
          <div className="w-full lg:w-2/5 flex justify-center items-center">
            <img
              src={product.image_url}
              alt={product.name}
              className="w-full max-h-80 object-contain rounded-2xl"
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
                    % تخفیف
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

            <InfoRow icon={<CalendarClock />} label="آخرین بروزرسانی:">
              {/* اینجا حتما باید رشته یا عدد باشه نه آبجکت */}
              <span>
                {latestOffer
                  ? `${formatPrice(
                      latestOffer.price
                    )} تومان در تاریخ ${formattedDate}`
                  : "نامشخص"}
              </span>
            </InfoRow>
          </div>
        </div>
        <div className="w-full lg:w-2/5 rounded-3xl shadow-sm bg-white hidden lg:block">
          <PriceTrendChart offers={offers} />
        </div>
      </div>

      <div className="offers-list w-4/7 gap-4 mt-6 p-4 bg-white">
        {(product.offers || []).map((offer, index) => (
          <OfferCard
            key={index}
            shopName={offer.shop_name}
            productName={offer.product_name}
            price={formatPrice(offer.price) + " تومان"}
          />
        ))}
      </div>
    </div>
  );
}

export default ProductDetail;
