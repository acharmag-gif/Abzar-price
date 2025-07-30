import React, { useState, useEffect, useRef, useCallback } from "react";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import axios from "axios";
import { Save, ChevronLeft } from "lucide-react";
import ProductTable from "../components/ProductTable";

function CreatePriceList() {
  const { brandId } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [products, setProducts] = useState([]);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [searchText, setSearchText] = useState(searchParams.get("search") || "");

  const page = parseInt(searchParams.get("page") || "1", 10);
  const cancelTokenRef = useRef(null);

  const LOCAL_KEY = `company_price_edits_${brandId}`;

  const loadEdits = () => {
    try {
      const stored = localStorage.getItem(LOCAL_KEY);
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  };

  const saveEdits = (productId, field, value) => {
    const edits = loadEdits();
    const existing = edits.find((e) => e.product_id === productId) || { product_id: productId };
    existing[field] = value;

    const newEdits = edits.filter((e) => e.product_id !== productId);
    newEdits.push(existing);

    localStorage.setItem(LOCAL_KEY, JSON.stringify(newEdits));
  };

  const clearEdits = () => {
    localStorage.removeItem(LOCAL_KEY);
  };

  const fetchProducts = useCallback(() => {
    if (!brandId) {
      setError("شناسه برند معتبر نیست.");
      setProducts([]);
      setLoading(false);
      return;
    }

    if (cancelTokenRef.current) {
      cancelTokenRef.current.cancel("درخواست قبلی لغو شد");
    }
    cancelTokenRef.current = axios.CancelToken.source();

    setLoading(true);
    setError(null);

    const queryParams = new URLSearchParams();
    queryParams.append("brand", brandId);
    queryParams.append("page", page.toString());
    if (searchText.trim()) {
      queryParams.append("search", searchText.trim());
    }

    axios
      .get(`http://localhost:8000/api/all-products?${brandId}`)
      .then(({ data }) => {
        const edits = loadEdits();
        const items = (data.results || []).map((p) => {
          const edit = edits.find((e) => e.product_id === p.id);
          return {
            ...p,
            price: edit?.price || "",
            carton_count: edit?.carton_count || "",
          };
        });
        setProducts(items);
        setTotalPages(data.total_pages || 1);
      })
      .catch((err) => {
        if (!axios.isCancel(err)) {
          setError("خطا در دریافت محصولات.");
          setProducts([]);
        }
      })
      .finally(() => setLoading(false));
  }, [brandId, page, searchText]);

  useEffect(() => {
    fetchProducts();
    return () => cancelTokenRef.current?.cancel();
  }, [fetchProducts]);

  const handleChange = (id, field, value) => {
    saveEdits(id, field, value);
    setProducts((prev) =>
      prev.map((p) => (p.id === id ? { ...p, [field]: value } : p))
    );
  };

  const handleSubmit = async () => {
    const payload = loadEdits().filter(
      (item) =>
        !isNaN(item.price) &&
        !isNaN(item.carton_count) &&
        item.price >= 0 &&
        item.carton_count >= 0
    );

    if (payload.length === 0) {
      setError("هیچ محصولی ویرایش نشده یا داده‌ها معتبر نیستند.");
      setSuccess(null);
      return;
    }

    setSaving(true);
    setError(null);
    setSuccess(null);

    try {
      // ارسال آرایه ای از آبجکت ها به سرور
      await axios.post(
        "http://localhost:8000/api/company-price/add/",
        payload,
        {
          headers: { "Content-Type": "application/json" },
        }
      );
      clearEdits();
      setSuccess("لیست قیمت با موفقیت ذخیره شد.");
      setProducts((prev) =>
        prev.map((p) => ({ ...p, price: "", carton_count: "" }))
      );
    } catch {
      setError("خطا در ذخیره اطلاعات.");
    } finally {
      setSaving(false);
    }
  };

  const goToPage = (newPage) => {
    if (newPage >= 1 && newPage <= totalPages && newPage !== page) {
      setSearchParams({
        page: newPage.toString(),
        search: searchText.trim(),
      });
    }
  };

  const handleSearchChange = (e) => {
    const val = e.target.value;
    setSearchText(val);
    setSearchParams({
      page: "1",
      search: val.trim(),
    });
  };

  const columns = [
    { header: "نام محصول", accessor: "name" },
    {
      header: "تعداد در کارتن",
      render: (product, onEdit) => (
        <input
          type="number"
          min="0"
          value={product.carton_count || ""}
          onChange={(e) => onEdit(product.id, "carton_count", e.target.value)}
        />
      ),
    },
    {
      header: "قیمت شرکت",
      render: (product, onEdit) => (
        <input
          type="number"
          min="0"
          step="0.01"
          value={product.price || ""}
          onChange={(e) => onEdit(product.id, "price", e.target.value)}
        />
      ),
    },
  ];

  return (
    <div className="w-full flex flex-col px-4 py-6 gap-4">
      <div className="flex justify-between items-center mb-4">
        <h1 className="text-2xl font-bold">ایجاد لیست قیمت</h1>
        <div className="flex gap-2">
          <button
            className="btn btn-sm btn-outline flex gap-1 items-center"
            onClick={() => navigate(-1)}
            disabled={saving}
          >
            <ChevronLeft size={16} />
            بازگشت
          </button>
          <button
            className="btn btn-sm btn-primary flex gap-1 items-center"
            onClick={handleSubmit}
            disabled={saving}
          >
            <Save size={16} />
            {saving ? "در حال ذخیره..." : "ذخیره"}
          </button>
        </div>
      </div>

      <div className="w-full flex justify-center">
        <input
          type="text"
          value={searchText}
          onChange={handleSearchChange}
          placeholder="جستجوی محصول..."
          className="w-7/8 max-w-4xl bg-gray-100 rounded-md py-2 px-4 outline-none"
        />
      </div>

      <div className="flex-1 overflow-hidden">
        {loading ? (
          <div className="text-center py-20 text-gray-500">در حال بارگذاری...</div>
        ) : error ? (
          <div className="text-center text-red-500 py-20">{error}</div>
        ) : products.length === 0 ? (
          <div className="text-center py-20 text-gray-500">هیچ محصولی یافت نشد.</div>
        ) : (
          <>
            <ProductTable
              products={products}
              columns={columns}
              onEdit={handleChange}
            />
            <div className="join my-4 flex justify-center items-center gap-2">
              <button
                className="btn join-item"
                onClick={() => goToPage(page - 1)}
                disabled={page <= 1}
              >
                « صفحه قبل
              </button>
              <span className="text-sm">
                صفحه {page} از {totalPages}
              </span>
              <button
                className="btn join-item"
                onClick={() => goToPage(page + 1)}
                disabled={page >= totalPages}
              >
                صفحه بعد »
              </button>
            </div>
          </>
        )}
      </div>

      {success && (
        <div className="mt-2 p-2 bg-green-100 text-green-700 rounded">{success}</div>
      )}
    </div>
  );
}

export default CreatePriceList;
