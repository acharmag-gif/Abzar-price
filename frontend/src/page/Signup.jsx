import React, { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { Smartphone, Lock, User } from "lucide-react";

export default function SignUpForm() {
  const navigate = useNavigate();
  const [step, setStep] = useState(1); // 1: phone, 2: OTP, 3: account info
  const [phone, setPhone] = useState("");
  const [otpCooldown, setOtpCooldown] = useState(0);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    setError,
    reset,
  } = useForm();

  // cooldown timer for resend OTP
  useEffect(() => {
    let timer;
    if (otpCooldown > 0) {
      timer = setTimeout(() => setOtpCooldown(otpCooldown - 1), 1000);
    }
    return () => clearTimeout(timer);
  }, [otpCooldown]);

  const onSendOtp = async (data) => {
    try {
      await axios.post("/api/send-otp", { phone: data.phone });
      setPhone(data.phone);
      setStep(2);
      setOtpCooldown(60);
      reset({ phone: data.phone });
    } catch (error) {
      setError("phone", {
        type: "manual",
        message: error.response?.data?.message || "ارسال کد موفق نبود",
      });
    }
  };

  const onVerifyOtp = async (data) => {
    try {
      await axios.post("/api/verify-otp", { phone, otp: data.otp });
      setStep(3);
      reset();
    } catch (error) {
      setError("otp", {
        type: "manual",
        message: error.response?.data?.message || "کد تایید اشتباه است",
      });
    }
  };

  const onRegister = async (data) => {
    try {
      await axios.post("/api/register", {
        phone,
        username: data.username,
        password: data.password,
      });
      alert("ثبت‌نام با موفقیت انجام شد.");
      setStep(1);
      setPhone("");
      reset();
      navigate("/login");
    } catch (error) {
      setError("username", {
        type: "manual",
        message: error.response?.data?.message || "خطا در ثبت‌نام",
      });
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-gray-50 to-gray-200 p-4">
      <div className="w-full max-w-5xl h-[650px] bg-white/90 backdrop-blur-xl rounded-2xl shadow-xl border border-gray-100 flex flex-col md:flex-row overflow-hidden">
        {/* تصویر سمت چپ */}
        <div
          className="hidden md:block w-1/2 h-full bg-cover bg-center"
          style={{ backgroundImage: "url('/signup-bg.webp')" }}
        />

        {/* فرم سمت راست */}
        <div className="w-full md:w-1/2 h-full flex flex-col justify-center p-6 sm:p-10">
          <h2 className="text-3xl font-bold text-center mb-6">ثبت‌نام کاربر</h2>

          {/* نشانگر مراحل */}
          <div className="flex justify-center mb-8 gap-4">
            {[1, 2, 3].map((s) => (
              <div key={s} className="flex flex-col items-center text-sm">
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center mb-1 font-bold ${
                    step >= s ? "bg-blue-600 text-white" : "bg-gray-300 text-gray-600"
                  }`}
                >
                  {s}
                </div>
                <span className={step >= s ? "text-blue-600 font-medium" : "text-gray-500"}>
                  {s === 1
                    ? "موبایل"
                    : s === 2
                    ? "کد تایید"
                    : "حساب"}
                </span>
              </div>
            ))}
          </div>

          {/* فرم‌ها */}
          <div className="flex-1">
            {step === 1 && (
              <form onSubmit={handleSubmit(onSendOtp)} className="space-y-5" noValidate>
                <div className="relative">
                  <Smartphone className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                  <input
                    type="tel"
                    placeholder="شماره موبایل"
                    {...register("phone", {
                      required: "شماره موبایل الزامی است",
                      pattern: {
                        value: /^09\d{9}$/,
                        message: "شماره معتبر نیست",
                      },
                    })}
                    className="w-full pl-10 pr-4 py-3 rounded-lg border border-gray-300 text-sm placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    dir="ltr"
                  />
                  {errors.phone && <p className="text-red-500 text-xs mt-1">{errors.phone.message}</p>}
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting || otpCooldown > 0}
                  className="w-full bg-blue-600 text-white py-3 rounded-lg hover:bg-blue-700 transition disabled:opacity-50 disabled:cursor-not-allowed text-sm font-semibold"
                >
                  {otpCooldown > 0 ? `ارسال مجدد (${otpCooldown}s)` : "ارسال کد تایید"}
                </button>
              </form>
            )}

            {step === 2 && (
              <form onSubmit={handleSubmit(onVerifyOtp)} className="space-y-5" noValidate>
                <p className="text-sm text-center text-gray-600">
                  کد تایید به {phone} ارسال شد.
                </p>

                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                  <input
                    type="text"
                    placeholder="کد تایید"
                    {...register("otp", {
                      required: "کد الزامی است",
                      pattern: {
                        value: /^\d{4,6}$/,
                        message: "کد معتبر نیست",
                      },
                    })}
                    className="w-full pl-10 pr-4 py-3 rounded-lg border border-gray-300 text-sm placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    dir="ltr"
                  />
                  {errors.otp && <p className="text-red-500 text-xs mt-1">{errors.otp.message}</p>}
                </div>

                <button
                  type="submit"
                  className="w-full bg-blue-600 text-white py-3 rounded-lg hover:bg-blue-700 transition text-sm font-semibold"
                >
                  تایید و ادامه
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setStep(1);
                    reset();
                    setPhone("");
                  }}
                  className="block w-full text-center text-sm text-gray-500 hover:text-blue-600"
                >
                  تغییر شماره
                </button>
              </form>
            )}

            {step === 3 && (
              <form onSubmit={handleSubmit(onRegister)} className="space-y-5" noValidate>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                  <input
                    type="text"
                    placeholder="نام کاربری"
                    {...register("username", {
                      required: "نام کاربری الزامی است",
                      minLength: {
                        value: 3,
                        message: "حداقل ۳ کاراکتر",
                      },
                    })}
                    className="w-full pl-10 pr-4 py-3 rounded-lg border border-gray-300 text-sm placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  {errors.username && <p className="text-red-500 text-xs mt-1">{errors.username.message}</p>}
                </div>

                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                  <input
                    type="password"
                    placeholder="رمز عبور"
                    {...register("password", {
                      required: "رمز عبور الزامی است",
                      minLength: {
                        value: 6,
                        message: "حداقل ۶ کاراکتر",
                      },
                    })}
                    className="w-full pl-10 pr-4 py-3 rounded-lg border border-gray-300 text-sm placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  {errors.password && <p className="text-red-500 text-xs mt-1">{errors.password.message}</p>}
                </div>

                <button
                  type="submit"
                  className="w-full bg-blue-600 text-white py-3 rounded-lg hover:bg-blue-700 transition text-sm font-semibold"
                >
                  ثبت‌نام
                </button>
              </form>
            )}
          </div>

          {/* رفتن به لاگین */}
          <div className="mt-6 text-center text-sm">
            <span className="text-gray-600">قبلاً ثبت‌نام کرده‌اید؟ </span>
            <button
              onClick={() => navigate("/login")}
              className="text-blue-600 hover:underline font-medium"
            >
              ورود به حساب
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
