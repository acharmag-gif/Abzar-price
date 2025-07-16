import React, { useState, useEffect, useRef } from "react";
import axios from "axios";

function Scraping() {
  const [link, setLink] = useState("");
  const [taskId, setTaskId] = useState(null);
  const [offers, setOffers] = useState([]);
  const [loading, setLoading] = useState(false);
  const ws = useRef(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (link.length < 1) {
      alert("لینک وارد نشده");
      return;
    }

    setOffers([]);
    setLoading(true);

    try {
      const res = await axios.post("http://localhost:8000/api/scrapetorob/", {
        url: link,
      });
      setTaskId(res.data.task_id);
    } catch (error) {
      alert("خطا در ارسال درخواست");
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!taskId) return;

    ws.current = new WebSocket(`ws://localhost:8000/ws/scrape/${taskId}/`);

    ws.current.onmessage = (event) => {
      const data = JSON.parse(event.data);

      if (data.finished) {
        setLoading(false);
        ws.current.close();
      } else if (data.error) {
        alert("خطا: " + data.error);
        setLoading(false);
        ws.current.close();
      } else {
        setOffers((prev) => [...prev, data]);
      }
    };

    ws.current.onerror = () => {
      alert("خطا در اتصال وب‌سوکت");
      setLoading(false);
    };

    return () => {
      if (ws.current) ws.current.close();
    };
  }, [taskId]);

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;
  const paginatedOffers = offers.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  return (
    <div className="p-5">
      <form onSubmit={handleSubmit} className="flex space-x-4">
        <input
          value={link}
          onChange={(e) => setLink(e.target.value)}
          placeholder="https://iranboor.com/product/alfra-puncher-aps-120/"
          className="input input-bordered w-2/3"
        />
        <button type="submit" className="btn btn-primary">
          استخراج
        </button>
      </form>

      {loading && (
        <div className="mt-5 space-y-3">
          {[...Array(5)].map((_, i) => (
            <div key={i} className="skeleton h-8 rounded bg-gray-300"></div>
          ))}
        </div>
      )}

      {!loading && offers.length > 0 && (
        <>
          <table className="table w-full mt-5">
            <thead>
              <tr>
                <th>ردیف</th>
                <th>نام فروشگاه</th>
                <th>نام محصول</th>
                <th>قیمت</th>
              </tr>
            </thead>
            <tbody>
              {paginatedOffers.map((item, index) => (
                <tr key={index}>
                  <td>{(currentPage - 1) * itemsPerPage + index + 1}</td>
                  <td>{item.shop_name}</td>
                  <td>{item.product_name}</td>
                  <td>{item.price}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="join mt-4">
            {Array.from({ length: Math.ceil(offers.length / itemsPerPage) }).map(
              (_, i) => (
                <button
                  key={i}
                  className={`join-item btn ${currentPage === i + 1 ? "btn-active" : ""}`}
                  onClick={() => setCurrentPage(i + 1)}
                >
                  {i + 1}
                </button>
              )
            )}
          </div>
        </>
      )}

      {!loading && offers.length === 0 && (
        <div className="mt-5 text-center text-gray-500">داده‌ای برای نمایش وجود ندارد</div>
      )}
    </div>
  );
}

export default Scraping;
