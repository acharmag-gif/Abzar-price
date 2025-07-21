import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { formatPrice } from "../utils/formatPrice";
import axios from "axios";

function ProductDetail() {
  const { id } = useParams(); // گرفتن id از URL
  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!id) return;

    const fetchProduct = async () => {
      try {
        setLoading(true);
        setError("");

        const response = await axios.get(
          `http://localhost:8000/api/products/${id}/`
        );
        setProduct(response.data);
        console.log(response.data);
      } catch (err) {
        setError("خطا در دریافت اطلاعات محصول.");
      } finally {
        setLoading(false);
      }
    };

    fetchProduct();
  }, [id]);

  if (loading) return <div>در حال بارگذاری...</div>;
  if (error) return <div className="text-red-500">{error}</div>;
  if (!product) return <div>محصولی یافت نشد.</div>;

  return (
    <div className="w-full flex flex-initial gap-4 justify-center pt-8">
      <div className="w-4/7 h-80 rounded-3xl shadow-sm">
        <h2>{product.name}</h2>
        <span>{formatPrice(product.regular_price)} تومان</span>
        <span>{formatPrice(product.price)} تومان</span>

      </div>
      <div className="w-2/5 h-80 rounded-3xl shadow-sm"></div>
    </div>
  );
}

export default ProductDetail;
