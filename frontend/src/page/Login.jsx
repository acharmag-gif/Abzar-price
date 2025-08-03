import React, { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { useNavigate } from "react-router-dom"; // تغییر به react-router-dom
import axios from "axios";
import { Lock, Smartphone } from "lucide-react";

export default function LoginForm() {
  const [mode, setMode] = useState("password"); // password | otp
  const [phoneForOtp, setPhoneForOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otpCooldown, setOtpCooldown] = useState(0);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    setError,
    reset,
  } = useForm();

  const navigate = useNavigate();

  // Timer for OTP resend cooldown
  useEffect(() => {
    let timer;
    if (otpCooldown > 0) {
      timer = setTimeout(() => setOtpCooldown(otpCooldown - 1), 1000);
    }
    return () => clearTimeout(timer);
  }, [otpCooldown]);

  // Password login handler
  const onPasswordLogin = async (data) => {
    try {
      const res = await axios.post(
        "http://localhost:8000/api/login/",
        {
          username: data.username,
          password: data.password,
        },
        {
          headers: {
            "Content-Type": "application/json",
            // اگر نیاز به توکن یا چیز دیگه داشتی:
            // Authorization: `Bearer ${token}`,
          },
        }
      );

      console.log("Login response:", res.data);
      localStorage.setItem("token", res.data.access);
      localStorage.setItem("refreshToken", res.data.refresh);
      localStorage.setItem("user", JSON.stringify(res.data.user));
      console.log("Before navigate");
      navigate("/dashboard", { replace: true });
      console.log("After navigate");
    } catch (error) {
      console.error("Error response:", error.response?.data);
      setError("password", {
        type: "manual",
        message:
          error.response?.data?.detail || "نام کاربری یا رمز عبور اشتباه است",
      });
    }
  };

  // Send OTP handler
  const onSendOtp = async (data, event) => {
    event.preventDefault();
    try {
      await axios.post("/api/send-otp", { phone: data.phone });
      setPhoneForOtp(data.phone);
      setOtpSent(true);
      setOtpCooldown(60);
      reset({ phone: data.phone });
    } catch (error) {
      console.error("Error response:", error.response?.data);
      setError("phone", {
        type: "manual",
        message: error.response?.data?.message || "ارسال کد موفق نبود",
      });
    }
  };

  // Verify OTP handler
  const onVerifyOtp = async (data, event) => {
    event.preventDefault();
    try {
      const res = await axios.post("/api/verify-otp", {
        phone: phoneForOtp,
        otp: data.otp,
      });
      console.log("Verify OTP response:", res.data);
      localStorage.setItem("token", res.data.access);
      localStorage.setItem("user", JSON.stringify(res.data.user));
      navigate("/dashboard", { replace: true });
    } catch (error) {
      console.error("Error response:", error.response?.data);
      setError("otp", {
        type: "manual",
        message: error.response?.data?.message || "کد تایید اشتباه است",
      });
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-gray-50 to-gray-200 p-4 sm:p-6 md:p-8">
      <div className="w-full max-w-5xl min-h-h-[650px] bg-white/90 backdrop-blur-lg rounded-2xl shadow-2xl border border-gray-100 flex flex-col md:flex-row overflow-hidden transition-all duration-300">
        {/* Left image section */}
        <div
          className="hidden md:block w-1/2 bg-cover bg-center"
          style={{ backgroundImage: "url('/industry.jpg')" }}
        />

        {/* Right form section */}
        <div className="w-full md:w-1/2 p-6 sm:p-8 lg:p-10 flex flex-col justify-center">
          <h2 className="text-3xl sm:text-4xl font-bold text-gray-900 text-center mb-8 sm:mb-10">
            ورود به حساب کاربری
          </h2>

          {/* Mode switcher links */}
          <div className="flex justify-center mb-8 gap-6 sm:gap-8">
            <div
              onClick={() => {
                setMode("password");
                setOtpSent(false);
                reset();
              }}
              className={`flex items-center gap-2 px-3 py-1 cursor-pointer transition-all duration-200 text-sm font-medium ${
                mode === "password"
                  ? "text-blue-600 border-b-2 border-blue-600"
                  : "text-gray-600 hover:text-blue-600 hover:border-b-2 hover:border-blue-600"
              }`}
            >
              <Lock size={18} />
              ورود با رمز عبور
            </div>
            <div
              onClick={() => {
                setMode("otp");
                setOtpSent(false);
                reset();
              }}
              className={`flex items-center gap-2 px-3 py-1 cursor-pointer transition-all duration-200 text-sm font-medium ${
                mode === "otp"
                  ? "text-blue-600 border-b-2 border-blue-600"
                  : "text-gray-600 hover:text-blue-600 hover:border-b-2 hover:border-blue-600"
              }`}
            >
              <Smartphone size={18} />
              ورود با کد تایید
            </div>
          </div>

          {/* Form container with fixed height */}
          <div className="flex flex-col min-h-[400px]">
            {/* Password form */}
            {mode === "password" && (
              <form
                onSubmit={handleSubmit(onPasswordLogin)}
                className="flex flex-col gap-6"
                noValidate
              >
                <div>
                  <input
                    type="text"
                    placeholder="نام کاربری"
                    {...register("username", {
                      required: "نام کاربری الزامی است",
                      minLength: {
                        value: 3,
                        message: "نام کاربری حداقل ۳ کاراکتر باشد",
                      },
                    })}
                    autoComplete="username"
                    className="w-full px-4 py-3 rounded-lg border border-gray-200 bg-white/50 text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all duration-200 text-sm text-right font-medium"
                    dir="rtl"
                  />
                  {errors.username && (
                    <p className="text-red-500 text-xs mt-1 font-medium">
                      {errors.username.message}
                    </p>
                  )}
                </div>

                <div>
                  <input
                    type="password"
                    placeholder="رمز عبور"
                    {...register("password", {
                      required: "رمز عبور الزامی است",
                      minLength: {
                        value: 6,
                        message: "رمز عبور باید حداقل ۶ کاراکتر باشد",
                      },
                    })}
                    autoComplete="current-password"
                    className="w-full px-4 py-3 rounded-lg border border-gray-200 bg-white/50 text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all duration-200 text-sm text-right font-medium"
                    dir="rtl"
                  />
                  {errors.password && (
                    <p className="text-red-500 text-xs mt-1 font-medium">
                      {errors.password.message}
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="bg-blue-600 text-white py-3 rounded-lg font-semibold hover:bg-blue-700 active:scale-95 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed text-sm"
                >
                  ورود
                </button>

                <div className="flex gap-6 justify-end text-sm text-gray-600">
                  <button
                    type="button"
                    onClick={() => navigate("/register")}
                    className="underline hover:text-blue-600 transition-colors duration-200"
                  >
                    ثبت نام
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate("/forgot-password")}
                    className="underline hover:text-blue-600 transition-colors duration-200"
                  >
                    فراموشی رمز عبور؟
                  </button>
                </div>
              </form>
            )}

            {/* OTP form */}
            {mode === "otp" && (
              <>
                {!otpSent && (
                  <form
                    onSubmit={handleSubmit(onSendOtp)}
                    className="flex flex-col gap-6"
                    noValidate
                  >
                    <div>
                      <input
                        type="tel"
                        placeholder="شماره موبایل"
                        {...register("phone", {
                          required: "شماره موبایل الزامی است",
                          pattern: {
                            value: /^09\d{9}$/,
                            message: "شماره موبایل نامعتبر است",
                          },
                        })}
                        className="w-full px-4 py-3 rounded-lg border border-gray-200 bg-white/50 text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all duration-200 text-sm text-right font-medium"
                        dir="rtl"
                      />
                      {errors.phone && (
                        <p className="text-red-500 text-xs mt-1 font-medium">
                          {errors.phone.message}
                        </p>
                      )}
                    </div>

                    <button
                      type="submit"
                      disabled={isSubmitting || otpCooldown > 0}
                      className="bg-blue-600 text-white py-3 rounded-lg font-semibold hover:bg-blue-700 active:scale-95 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed text-sm"
                    >
                      {otpCooldown > 0
                        ? `ارسال مجدد کد (${otpCooldown}s)`
                        : "ارسال کد تایید"}
                    </button>
                  </form>
                )}

                {otpSent && (
                  <form
                    onSubmit={handleSubmit(onVerifyOtp)}
                    className="flex flex-col gap-6"
                    noValidate
                  >
                    <p className="text-center mb-4 text-gray-600 text-sm font-medium">
                      کد تایید برای شماره {phoneForOtp} ارسال شد
                    </p>

                    <div>
                      <input
                        type="text"
                        placeholder="کد تایید (OTP)"
                        {...register("otp", {
                          required: "کد تایید الزامی است",
                          pattern: {
                            value: /^\d{4,6}$/,
                            message: "کد تایید نامعتبر است",
                          },
                        })}
                        className="w-full px-4 py-3 rounded-lg border border-gray-200 bg-white/50 text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all duration-200 text-sm text-right font-medium"
                        dir="rtl"
                      />
                      {errors.otp && (
                        <p className="text-red-500 text-xs mt-1 font-medium">
                          {errors.otp.message}
                        </p>
                      )}
                    </div>

                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="bg-blue-600 text-white py-3 rounded-lg font-semibold hover:bg-blue-700 active:scale-95 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed text-sm"
                    >
                      تایید و ورود
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setOtpSent(false);
                        reset();
                      }}
                      className="mt-4 text-right text-sm text-gray-600 hover:text-blue-600 font-medium transition-colors duration-200"
                    >
                      تغییر شماره موبایل
                    </button>
                  </form>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
