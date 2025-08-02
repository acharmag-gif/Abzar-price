import React, { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { User, Lock, Mail, Loader2, Wrench } from "lucide-react";
import { useNavigate, Navigate } from "react-router-dom";
import axios from "../utils/axiosInstance";

export default function LoginForm() {
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    reset,
  } = useForm();
  const [showForgot, setShowForgot] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const navigate = useNavigate();
  const [isAuthenticated, setIsAuthenticated] = useState(null);

  // بررسی اعتبار توکن هنگام بارگذاری کامپوننت
  useEffect(() => {
    const checkToken = async () => {
      const token = localStorage.getItem("access_token");
      if (token) {
        try {
          // درخواست به یک endpoint محافظت‌شده برای بررسی اعتبار توکن
          await axios.get("/api/profile/", {
            headers: { Authorization: `Bearer ${token}` },
          });
          setIsAuthenticated(true); // توکن معتبر است
        } catch (error) {
          console.error("توکن نامعتبر است:", error.response?.data || error.message);
          localStorage.removeItem("access_token");
          localStorage.removeItem("refresh_token");
          setIsAuthenticated(false); // توکن نامعتبر است
        }
      } else {
        setIsAuthenticated(false); // هیچ توکنی وجود ندارد
      }
    };
    checkToken();
  }, []);

  // اگر هنوز در حال بررسی توکن هستیم، چیزی نمایش نده
  if (isAuthenticated === null) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-gray-50 to-gray-200">
        <Loader2 className="animate-spin text-blue-600" size={32} />
      </div>
    );
  }

  // اگر کاربر احراز هویت شده است، به داشبورد ریدایرکت کن
  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  const onSubmit = async (data) => {
    setErrorMessage("");
    setSuccessMessage("");
    try {
      const response = await axios.post("/api/token/", {
        username: data.username,
        password: data.password,
      });
      const { access, refresh } = response.data;
      localStorage.setItem("access_token", access);
      localStorage.setItem("refresh_token", refresh);
      axios.defaults.headers.common["Authorization"] = `Bearer ${access}`;
      setSuccessMessage("ورود با موفقیت انجام شد!");
      reset();
      setTimeout(() => {
        navigate("/dashboard", { replace: true });
      }, 1000);
    } catch (error) {
      setErrorMessage("نام کاربری یا رمز عبور اشتباه است.");
      console.error("خطا در لاگین:", error.response?.data || error.message);
    }
  };

  const onForgotSubmit = async (data) => {
    setErrorMessage("");
    setSuccessMessage("");
    try {
      // فرضاً endpoint برای بازیابی رمز عبور /api/password-reset/
      await axios.post("/api/password-reset/", { email: data.email });
      setSuccessMessage("لینک بازیابی رمز عبور به ایمیل شما ارسال شد.");
      setTimeout(() => setShowForgot(false), 2000);
    } catch (error) {
      setErrorMessage("خطایی در ارسال لینک بازیابی رخ داد.");
      console.error("خطا در بازیابی رمز:", error.response?.data || error.message);
    }
  };

  const goToRegister = () => {
    navigate("/signup");
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-gray-50 to-gray-200 p-4 md:p-8">
      <div className="w-full max-w-5xl bg-white/90 backdrop-blur-xl rounded-3xl shadow-2xl border border-gray-200/50 flex flex-col md:flex-row overflow-hidden min-h-[600px] animate-fadeIn">
        {/* بخش تصویر ابزارآلات */}
        <div
          className="hidden md:block w-1/2 bg-cover bg-center relative"
          style={{
            backgroundImage: `url('https://images.unsplash.com/photo-1581235720704-06d3acfcb424?ixlib=rb-4.0.3&auto=format&fit=crop&w=1350&q=80')`,
          }}
        >
          <div className="h-full w-full bg-black/40 flex items-center justify-center">
            <div className="text-center">
              <Wrench className="text-white mx-auto mb-4" size={48} />
              <h3 className="text-white text-2xl font-bold">ابزارآلات حرفه‌ای</h3>
              <p className="text-white/80 text-sm mt-2">کیفیت و دقت در هر پروژه</p>
            </div>
          </div>
        </div>

        {/* بخش فرم */}
        <div className="w-full md:w-1/2 p-6 md:p-10 flex flex-col justify-center">
          <div className="flex items-center justify-center mb-6">
            <Wrench className="text-blue-600 mr-2" size={32} />
            <h2 className="text-3xl md:text-4xl font-bold text-gray-800">
              {showForgot ? "بازیابی رمز عبور" : "ورود به حساب کاربری"}
            </h2>
          </div>

          {!showForgot ? (
            <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5">
              {/* نام کاربری */}
              <div className="relative">
                <User className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={20} />
                <input
                  type="text"
                  placeholder="نام کاربری"
                  autoComplete="username"
                  {...register("username", {
                    required: "نام کاربری الزامی است",
                    minLength: { value: 3, message: "نام کاربری باید حداقل ۳ کاراکتر باشد" },
                  })}
                  className="w-full pr-12 pl-4 py-3 rounded-xl border border-gray-300 bg-white/70 text-gray-800 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all duration-300 text-right"
                />
                {errors.username && (
                  <p className="text-red-500 text-sm mt-1 pr-2">{errors.username.message}</p>
                )}
              </div>

              {/* رمز عبور */}
              <div className="relative">
                <Lock className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={20} />
                <input
                  type="password"
                  placeholder="رمز عبور"
                  autoComplete="current-password"
                  {...register("password", {
                    required: "رمز عبور الزامی است",
                    minLength: { value: 6, message: "رمز عبور باید حداقل ۶ کاراکتر باشد" },
                  })}
                  className="w-full pr-12 pl-4 py-3 rounded-xl border border-gray-300 bg-white/70 text-gray-800 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all duration-300 text-right"
                />
                {errors.password && (
                  <p className="text-red-500 text-sm mt-1 pr-2">{errors.password.message}</p>
                )}
              </div>

              {/* پیام‌های خطا و موفقیت */}
              {errorMessage && (
                <p className="text-red-500 text-sm text-center animate-pulse">{errorMessage}</p>
              )}
              {successMessage && (
                <p className="text-green-500 text-sm text-center animate-pulse">{successMessage}</p>
              )}

              {/* دکمه‌ها */}
              <div className="flex gap-4 mt-4">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 bg-gradient-to-r from-blue-600 to-indigo-600 text-white py-3 rounded-xl font-semibold hover:from-blue-700 hover:to-indigo-700 active:scale-95 transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="animate-spin mr-2" size={20} />
                      در حال ورود...
                    </>
                  ) : (
                    "ورود"
                  )}
                </button>
                <button
                  type="button"
                  onClick={goToRegister}
                  className="flex-1 border border-gray-800 text-gray-800 py-3 rounded-xl font-semibold hover:bg-gray-100 active:scale-95 transition-all duration-300"
                >
                  ثبت نام
                </button>
              </div>

              <button
                type="button"
                onClick={() => setShowForgot(true)}
                className="mt-4 text-right text-sm text-gray-600 hover:text-blue-600 transition-colors"
              >
                فراموشی رمز عبور؟
              </button>
            </form>
          ) : (
            <ForgotPasswordForm onBack={() => setShowForgot(false)} onSubmit={onForgotSubmit} />
          )}
        </div>
      </div>
    </div>
  );
}

function ForgotPasswordForm({ onBack, onSubmit }) {
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm();
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const handleForgotSubmit = async (data) => {
    setErrorMessage("");
    setSuccessMessage("");
    try {
      await onSubmit(data);
    } catch (error) {
      setErrorMessage("خطایی در ارسال لینک بازیابی رخ داد.");
    }
  };

  return (
    <form onSubmit={handleSubmit(handleForgotSubmit)} className="flex flex-col gap-5">
      <div className="relative">
        <Mail className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={20} />
        <input
          type="email"
          placeholder="ایمیل خود را وارد کنید"
          {...register("email", {
            required: "ایمیل الزامی است",
            pattern: {
              value: /^\S+@\S+$/i,
              message: "ایمیل نامعتبر است",
            },
          })}
          className="w-full pr-12 pl-4 py-3 rounded-xl border border-gray-300 bg-white/70 text-gray-800 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all duration-300 text-right"
        />
        {errors.email && (
          <p className="text-red-500 text-sm mt-1 pr-2">{errors.email.message}</p>
        )}
      </div>

      {errorMessage && (
        <p className="text-red-500 text-sm text-center animate-pulse">{errorMessage}</p>
      )}
      {successMessage && (
        <p className="text-green-500 text-sm text-center animate-pulse">{successMessage}</p>
      )}

      <div className="flex gap-4 mt-4">
        <button
          type="submit"
          disabled={isSubmitting}
          className="flex-1 bg-gradient-to-r from-blue-600 to-indigo-600 text-white py-3 rounded-xl font-semibold hover:from-blue-700 hover:to-indigo-700 active:scale-95 transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="animate-spin mr-2" size={20} />
              در حال ارسال...
            </>
          ) : (
            "ارسال لینک بازیابی"
          )}
        </button>
        <button
          type="button"
          onClick={onBack}
          className="flex-1 border border-gray-800 text-gray-800 py-3 rounded-xl font-semibold hover:bg-gray-100 active:scale-95 transition-all duration-300"
        >
          بازگشت
        </button>
      </div>
    </form>
  );
}