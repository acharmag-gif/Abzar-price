import { useQuery } from "@tanstack/react-query";
import { fetchProducts } from "./api";
import ProductCandidates from "./ProductCandidates";

export default function ProductList({ status = "pending" }) {
  const { data, isLoading } = useQuery({
    queryKey: ["products", status],
    queryFn: () => fetchProducts({ page: 1, limit: 10, status }),
  });

  if (isLoading) return <p>در حال بارگذاری محصولات...</p>;
  if (!data || !data.results) return <p>محصولی پیدا نشد.</p>;

  return (
    <div className="space-y-6">
      {data.results.map((item) => (
        <div key={item.product.id} className="border rounded-xl p-4 shadow-sm">
          <h3 className="font-bold">{item.product.name}</h3>
          <p className="text-sm text-gray-500">
            شناسه: {item.product.id} | سایت: {item.product.site_name}
          </p>

          <div className="mt-3">
            {/* ✅ candidates رو مستقیم پاس میدیم */}
            <ProductCandidates
              productId={item.product.id}
              candidates={item.candidates}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
