import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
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

        const response = await axios.get(`http://localhost:8000/api/products/${id}/`);
        setProduct(response.data);
        console.log(response.data)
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
    <div>
      <h1>{product.name}</h1>
      <p>قیمت: {product.regular_price}</p>
      <p>موجودی: {product.stock_quantity}</p>
      {/* بقیه اطلاعات محصول */}
    </div>
  );
}

export default ProductDetail;
