// src/page/Login.jsx
import React, { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { Lock, Smartphone, Eye, EyeOff } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { loginUser, clearError, fetchUserProfile } from "../redux/authSlice";

const OTP_ENABLED = false;

export default function LoginForm() {
  const [mode, setMode] = useState("password");
  const [showPass, setShowPass] = useState(false);
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm();

  const dispatch = useDispatch();
  const { loading, error } = useSelector((s) => s.auth);
  const navigate = useNavigate();

  useEffect(() => {
    dispatch(clearError());
    return () => dispatch(clearError());
  }, [mode, dispatch]);

  const onPasswordLogin = async (data) => {
    try {
      // login: backend هم username و هم email را می‌پذیرد (داخل thunk هندل می‌شود)
      await dispatch(
        loginUser({ username: data.username, password: data.password })
      ).unwrap();

      // برای همگام‌سازی کامل state (user/role) بلافاصله پروفایل را بگیر
      await dispatch(fetchUserProfile()).unwrap();

      navigate("/dashboard", { replace: true });
    } catch (err) {
      dispatch(clearError());
      setError("password", {
        type: "manual",
        message: err || "نام کاربری یا رمز اشتباه است",
      });
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-gray-50 to-gray-200 p-4">
      <div className="w-full max-w-6xl bg-white/90 backdrop-blur-md rounded-2xl shadow-2xl border border-gray-100 overflow-hidden grid grid-cols-1 md:grid-cols-2">
        <div
          className="hidden md:block bg-center bg-cover"
          style={{ backgroundImage: "url('/industry.jpg')" }}
        />
        <div className="p-6 sm:p-8 lg:p-10">
          <h1 className="text-2xl sm:text-3xl font-bold text-center mb-8">
            ورود به حساب
          </h1>

          <div className="flex justify-center gap-8 mb-8">
            <button
              type="button"
              onClick={() => {
                setMode("password");
                reset();
              }}
              className={`flex items-center gap-2 pb-1 text-sm font-medium border-b-2 ${
                mode === "password"
                  ? "text-blue-600 border-blue-600"
                  : "text-gray-600 border-transparent hover:text-blue-600"
              }`}
            >
              <Lock size={18} /> ورود با رمز
            </button>
            {OTP_ENABLED && (
              <button
                type="button"
                onClick={() => {
                  setMode("otp");
                  reset();
                }}
                className={`flex items-center gap-2 pb-1 text-sm font-medium border-b-2 ${
                  mode === "otp"
                    ? "text-blue-600 border-blue-600"
                    : "text-gray-600 border-transparent hover:text-blue-600"
                }`}
              >
                <Smartphone size={18} /> ورود با کد
              </button>
            )}
          </div>

          {error && (
            <div className="text-red-600 text-sm bg-red-100 p-2 rounded mb-4 text-center">
              {String(error)}
            </div>
          )}

          <div className="space-y-6">
            {mode === "password" && (
              <form
                onSubmit={handleSubmit(onPasswordLogin)}
                noValidate
                className="space-y-5"
              >
                <div>
                  <input
                    type="text"
                    placeholder="نام کاربری یا ایمیل"
                    autoComplete="username"
                    dir="rtl"
                    className="w-full px-4 py-3 rounded-lg border border-gray-200 bg-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                    {...register("username", {
                      required: "نام کاربری/ایمیل الزامی است",
                      minLength: { value: 3, message: "حداقل ۳ کاراکتر" },
                    })}
                  />
                  {errors.username && (
                    <p className="text-red-600 text-xs mt-1">
                      {errors.username.message}
                    </p>
                  )}
                </div>

                <div className="relative">
                  <input
                    type={showPass ? "text" : "password"}
                    placeholder="رمز عبور"
                    autoComplete="current-password"
                    dir="rtl"
                    className="w-full px-4 py-3 rounded-lg border border-gray-200 bg-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm pr-10"
                    {...register("password", {
                      required: "رمز عبور الزامی است",
                      minLength: { value: 6, message: "حداقل ۶ کاراکتر" },
                    })}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((s) => !s)}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-700"
                    aria-label={showPass ? "پنهان کردن رمز" : "نمایش رمز"}
                  >
                    {showPass ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                  {errors.password && (
                    <p className="text-red-600 text-xs mt-1">
                      {errors.password.message}
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting || loading}
                  className="w-full bg-blue-600 text-white py-3 rounded-lg font-semibold hover:bg-blue-700 active:scale-95 transition disabled:opacity-50"
                >
                  {loading ? "در حال ورود..." : "ورود"}
                </button>

                <div className="flex justify-between text-xs sm:text-sm text-gray-600">
                  <button
                    type="button"
                    onClick={() => navigate("/register")}
                    className="hover:text-blue-600 underline"
                  >
                    ثبت نام
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate("/forgot-password")}
                    className="hover:text-blue-600 underline"
                  >
                    فراموشی رمز؟
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
