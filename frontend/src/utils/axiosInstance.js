// utils/axiosInstance.js
import axios from "axios";

const axiosInstance = axios.create({
  baseURL: "http://localhost:8000/api", // آدرس بک‌اند خودت رو اینجا وارد کن
  headers: {
    "Content-Type": "application/json",
  },
});

// Interceptor برای اضافه کردن توکن به هر درخواست
axiosInstance.interceptors.request.use(
  (config) => {
    const accessToken = localStorage.getItem("accessToken");
    if (accessToken) {
      config.headers["Authorization"] = `Bearer ${accessToken}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Interceptor برای مدیریت خطاها (اختیاری اما توصیه می‌شود)
axiosInstance.interceptors.response.use(
  (response) => {
    return response;
  },
  async (error) => {
    const originalRequest = error.config;

    // اگر خطای 401 (Unauthorized) بود و قبلاً تلاش برای رفرش توکن نکرده بودیم
    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;
      try {
        const refreshToken = localStorage.getItem("refreshToken");
        if (refreshToken) {
          // ارسال درخواست برای رفرش توکن
          const response = await axios.post(
            "/api/token/refresh/", // URL رفرش توکن خودت رو اینجا بگذار
            { refresh: refreshToken }
          );
          const newAccessToken = response.data.access;
          localStorage.setItem("accessToken", newAccessToken);

          // به‌روزرسانی هدر درخواست اصلی و تکرار آن
          axiosInstance.defaults.headers.common[
            "Authorization"
          ] = `Bearer ${newAccessToken}`;
          originalRequest.headers["Authorization"] = `Bearer ${newAccessToken}`;
          return axiosInstance(originalRequest);
        }
      } catch (refreshError) {
        // اگر رفرش توکن هم ناموفق بود، کاربر رو logout کن
        console.error("Token refresh failed:", refreshError);
        localStorage.clear();
        window.location.href = "/login";
        return Promise.reject(refreshError);
      }
    }

    // اگر خطای 403 بود، می‌توانید پیام مناسب نمایش دهید
    if (error.response?.status === 403) {
      console.error("Forbidden: You do not have permission to perform this action.");
    }
    
    return Promise.reject(error);
  }
);

export default axiosInstance;