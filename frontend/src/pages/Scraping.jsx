import axios from "axios";
import React, { useState } from "react";
import Loading from "../component/Loading";
import { useLoading } from "../context/LoadingContext";

function Scraping() {
  const [link, setLink] = useState("");
  const [response, setResponse] = useState([]);
  const { loading, setLoading } = useLoading(); // اینجا اصلاح شد

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (link.length < 1) {
      console.log("لینک وارد نشده");
      return;
    }

    try {
      setLoading(true); // شروع لودینگ
      const res = await axios.post("http://localhost:8000/api/scrapetorob/", {
        url: link,
      });
      setResponse(res.data.offers);
      setLink("");
    } catch (error) {
      console.error("خطا در ارسال درخواست:", error);
    } finally {
      setLoading(false); // پایان لودینگ
    }
  };

  return (
    <>
      {loading ? (
        <Loading />
      ) : (
        <div className="flex-initial pt-5 h-full w-full">
          <form
            onSubmit={handleSubmit}
            className="w-full flex-initial pr-20 space-x-5"
          >
            <legend className="fieldset-legend text-xl">لینک محصول:</legend>
            <input
              pattern="^(https?://)?([a-zA-Z0-9]([a-zA-Z0-9-].*[a-zA-Z0-9])?.)+[a-zA-Z].*$"
              onChange={(e) => setLink(e.target.value)}
              value={link}
              type="text"
              className="pr-5 pl-5 input w-2/5 border border-gray-300 focus:outline-none focus:shadow-sm rounded-sm"
              placeholder="https://iranboor.com/product/alfra-puncher-aps-120/"
            />
            <button className="btn btn-primary shadow-sm">استخراج</button>
          </form>

          <div className="overflow-x-auto pt-12 pr-20 pl-20">
            <table className="table">
              <thead>
                <tr>
                  <th>ردیف</th>
                  <th>نام فروشگاه</th>
                  <th>نام محصول</th>
                  <th>قیمت</th>
                </tr>
              </thead>
              <tbody>
                {response.length > 0 ? (
                  response.map((item, index) => (
                    <tr key={index}>
                      <th>{index + 1}</th>
                      <td>{item.shop_name}</td>
                      <td>{item.product_name}</td>
                      <td>{item.price}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="4" className="text-center">
                      داده‌ای برای نمایش وجود ندارد
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}

export default Scraping;
