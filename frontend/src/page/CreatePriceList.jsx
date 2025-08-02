import React, { useEffect, useState, useCallback, useRef } from "react";
import axios from "../utils/axiosInstance";
import { useParams, useSearchParams, useNavigate } from "react-router-dom";
import ProductTable from "../components/ProductTable";

function CreatePriceList() {
  const { brandId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const [products, setProducts] = useState([]);
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [error, setError] = useState(null);

  const [searchText, setSearchText] = useState(searchParams.get("search") || "");
  const [page, setPage] = useState(parseInt(searchParams.get("page")) || 1);
  const [totalPages, setTotalPages] = useState(1);

  const cancelTokenRef = useRef(null);
  const pageSize = 10;

  // برای نگهداری ویرایش‌ها
  const [edits, setEdits] = useState({});

  const fetchProducts = useCallback(() => {
    if (!brandId) {
      setError("شناسه برند معتبر نیست.");
      setProducts([]);
      setLoadingProducts(false);
      return;
    }

    if (cancelTokenRef.current) {
      cancelTokenRef.current.cancel("لغو درخواست قبلی");
    }
    cancelTokenRef.current = axios.CancelToken.source();

    setLoadingProducts(true);
    setError(null);

    const queryParams = new URLSearchParams();
    queryParams.append("page", page.toString());
    if (searchText.trim()) queryParams.append("search", searchText.trim());

    axios
      .get(`http://localhost:8000/api/all-products/?${queryParams.toString()}`, {
        cancelToken: cancelTokenRef.current.token,
      })
      .then(({ data }) => {
        setTotalPages(Math.ceil(data.count / pageSize));
        setProducts(data.results || []);

        // بارگذاری ویرایش‌ها از localStorage
        const storedEdits = localStorage.getItem(`price_list_${brandId}`);
        if (storedEdits) {
          setEdits(JSON.parse(storedEdits));
        } else {
          setEdits({});
        }
      })
      .catch((err) => {
        if (!axios.isCancel(err)) {
          setError("خطا در دریافت محصولات");
          setProducts([]);
        }
      })
      .finally(() => setLoadingProducts(false));
  }, [brandId, page, searchText]);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  const changePage = (newPage) => {
    if (newPage < 1 || newPage > totalPages) return;
    setPage(newPage);
    setSearchParams({ page: newPage.toString(), search: searchText.trim() });
  };

  const handleSearchChange = (e) => {
    const val = e.target.value;
    setSearchText(val);
    setPage(1);
    setSearchParams({ page: "1", search: val.trim() });
  };

  const handleEditChange = (productId, field, value) => {
    setEdits((prev) => {
      const updated = {
        ...prev,
        [productId]: {
          ...prev[productId],
          [field]: value,
        },
      };
      localStorage.setItem(`price_list_${brandId}`, JSON.stringify(updated));
      return updated;
    });
  };

  const columns = [
    {
      header: "نام محصول",
      accessor: "name",
      className: "text-right",
    },
    {
      header: "قیمت شرکت",
      className: "w-32",
      render: (product) => (
        <input
          type="number"
          min="0"
          className="border rounded p-1 w-full text-left"
          value={edits[product.id]?.price || ""}
          onChange={(e) => handleEditChange(product.id, "price", e.target.value)}
          placeholder="قیمت"
        />
      ),
    },
    {
      header: "تعداد در کارتن",
      className: "w-32",
      render: (product) => (
        <input
          type="number"
          min="0"
          className="border rounded p-1 w-full text-left"
          value={edits[product.id]?.carton_count || ""}
          onChange={(e) => handleEditChange(product.id, "carton_count", e.target.value)}
          placeholder="تعداد"
        />
      ),
    },
  ];

  const handleSubmit = async () => {
    const editedProducts = Object.entries(edits).filter(
      ([product_id, val]) =>
        val.price &&
        val.carton_count &&
        !isNaN(Number(val.price)) &&
        !isNaN(Number(val.carton_count)) &&
        products.some((p) => p.id === Number(product_id))
    );

    if (editedProducts.length === 0) {
      alert("لطفا حداقل یک محصول را با اطلاعات کامل (قیمت و تعداد) وارد کنید.");
      return;
    }

    try {
      const results = await Promise.all(
        editedProducts.map(([product_id, data]) => {
          const price = Number(data.price);
          const carton_count = Number(data.carton_count);
          const payload = {
            product_id: Number(product_id),
            price,
            carton_count,
          };
          console.log("ارسال داده‌ها:", payload); // برای بررسی داده‌های ارسالی
          return axios
            .post("http://localhost:8000/api/company-price/add/", payload)
            .then((response) => ({
              product_id,
              status: response.status,
              data: response.data,
            }))
            .catch((err) => ({
              product_id,
              error: err.response?.data || err.message,
              status: err.response?.status,
            }));
        })
      );

      // بررسی نتایج
      const errors = results.filter((result) => result?.error);
      if (errors.length > 0) {
        console.error("خطاها:", errors);
        alert("بعضی محصولات با خطا مواجه شدند. لطفا کنسول را بررسی کنید.");
      } else {
        alert("لیست قیمت با موفقیت ارسال شد.");
        localStorage.removeItem(`price_list_${brandId}`);
        setEdits({});
        navigate(`/create-price-list`);
      }
    } catch (err) {
      console.error("خطای کلی:", err);
      alert("ارسال اطلاعات با خطا مواجه شد. لطفا دوباره تلاش کنید.");
    }
  };

  return (
    <div className="container mx-auto p-5 max-w-4xl">
      <h2 className="mb-4 text-xl font-bold">
        ایجاد لیست قیمت برای برند {brandId}
      </h2>

      <input
        type="text"
        placeholder="جستجوی محصول..."
        value={searchText}
        onChange={handleSearchChange}
        className="border rounded px-3 py-2 mb-5 w-full"
      />

      {loadingProducts && <p>در حال بارگذاری محصولات ...</p>}
      {error && <p className="text-red-600">{error}</p>}

      {!loadingProducts && !error && products.length === 0 && (
        <p>محصولی یافت نشد.</p>
      )}

      {products.length > 0 && <ProductTable products={products} columns={columns} />}

      <div className="my-4 flex justify-center items-center gap-4">
        <button
          onClick={() => changePage(page - 1)}
          disabled={page === 1}
          className="px-3 py-1 border rounded disabled:opacity-50"
        >
          قبلی
        </button>
        <span>
          صفحه {page} از {totalPages}
        </span>
        <button
          onClick={() => changePage(page + 1)}
          disabled={page === totalPages}
          className="px-3 py-1 border rounded disabled:opacity-50"
        >
          بعدی
        </button>
      </div>

      <button
        onClick={handleSubmit}
        disabled={loadingProducts || products.length === 0}
        className="bg-blue-600 text-white px-6 py-2 rounded hover:bg-blue-700 disabled:opacity-50"
      >
        ارسال لیست قیمت
      </button>
    </div>
  );
}

export default CreatePriceList;