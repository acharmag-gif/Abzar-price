import React from "react";

function Product_card({ name, image_url, price, regular_price, stock_status }) {
  const showPrice = parseInt(price) > 0;
  const showRegularPrice = parseInt(regular_price) > 0;

  return (
    <div className="shadow-md w-46 h-64 rounded-2xl p-4 flex flex-col justify-between bg-white">
      <div className="flex justify-center">
        <img
          className="w-32 h-32 object-contain"
          src={image_url}
          alt={name}
        />
      </div>

      <div className="flex flex-col items-start mt-2">
        {showRegularPrice && (
          <span className="text-[12px] text-gray-500 self-end">
            {Number(regular_price).toLocaleString()} تومان
          </span>
        )}

        <div className="flex justify-between items-center w-full">
          <span className="text-base font-bold text-green-600">
            {showPrice ? `${Number(price).toLocaleString()} تومان` : "—"}
          </span>

          <span
            className={`text-xs px-2 py-1 rounded-full ${
              stock_status === "instock"
                ? "bg-green-100 text-green-700"
                : "bg-red-100 text-red-700"
            }`}
          >
            {stock_status === "instock" ? "موجود" : "ناموجود"}
          </span>
        </div>
      </div>

      <p className="text-xs mt-1 line-clamp-2 text-gray-700 leading-snug">
        {name}
      </p>
    </div>
  );
}

export default Product_card;
