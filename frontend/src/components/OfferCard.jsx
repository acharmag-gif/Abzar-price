import React from "react";

function OfferCard({ shopName, productName, price, url }) {
  return (
    <div className="w-full bg-white p-4 border-b border-gray-100 space-y-2">
      <div className="flex justify-between items-center">
        <h3 className="text-gray-800 font-semibold text-base">{shopName}</h3>
      </div>

      <div className="flex justify-between items-center">
        <p className="text-gray-700 text-sm truncate text-wrap max-w-6/8">{productName}</p>

        <p className="text-green-600 font-bold text-sm">
          {price === "0 تومان" ? <p className="text-gray-400">ناموجود</p> : price}
        </p>
      </div>
    </div>
  );
}

export default OfferCard;
