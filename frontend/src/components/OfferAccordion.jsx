import React, { useState } from "react";
import moment from "jalali-moment";
import { ChevronDown, ChevronUp } from "lucide-react";
import { formatPrice } from "../utils/formatPrice";

function OfferAccordion({ offers = [] }) {
  const [openDates, setOpenDates] = useState({});

  // گروه‌بندی بر اساس تاریخ
  const groupedOffers = offers.reduce((acc, offer) => {
    const date = moment(offer.created_at).locale("fa").format("YYYY/MM/DD");
    if (!acc[date]) acc[date] = [];
    acc[date].push(offer);
    return acc;
  }, {});

  const toggleDate = (date) => {
    setOpenDates((prev) => ({
      ...prev,
      [date]: !prev[date],
    }));
  };

  return (
    <div className="space-y-3">
      {Object.entries(groupedOffers).map(([date, items]) => {
        const isOpen = !!openDates[date];
        return (
          <div
            key={date}
            className="border border-gray-200 rounded-lg overflow-hidden"
          >
            {/* هدر */}
            <div
              onClick={() => toggleDate(date)}
              className="flex justify-between items-center cursor-pointer py-2 px-4 text-sm font-semibold text-gray-700 bg-gray-50"
            >
              <span>{date}</span>
              {isOpen ? (
                <ChevronUp size={18} className="text-gray-500" />
              ) : (
                <ChevronDown size={18} className="text-gray-500" />
              )}
            </div>

            {/* محتوا */}
            {isOpen && (
              <div className="px-4 py-2">
                <div className="flex flex-col">
                  {items.map((offer, idx) => (
                    <div
                      key={idx}
                      className="flex justify-between items-start py-3 border-b border-gray-100 last:border-0"
                    >
                      <div className="flex-1 min-w-0">
                        <p className="text-gray-800 text-sm truncate">
                          {offer.shop_name || offer.source}
                        </p>
                        <p className="text-gray-500 text-xs truncate">
                          {offer.product_name}
                        </p>
                      </div>
                      <div className="w-32 text-end flex-shrink-0">
                        {!offer.price || offer.price === 0 ? (
                          <span className="text-gray-400 text-sm">
                            ناموجود
                          </span>
                        ) : (
                          <span className="text-green-600 font-bold text-sm">
                            {formatPrice(offer.price)} تومان
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export default OfferAccordion;
