import React, { useState } from "react";
import { useForm } from "react-hook-form";
import { useNavigate } from "react-router";

export default function RegisterForm() {
  const [step, setStep] = useState(1); // 1: شماره موبایل, 2: تایید OTP
  const [phone, setPhone] = useState("");
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    reset,
  } = useForm();

  let navigate = useNavigate();

  const onPhoneSubmit = (data) => {
    console.log("ارسال شماره موبایل برای OTP:", data.phone);
    setPhone(data.phone);
    setStep(2);
    reset();
    // اینجا درخواست ارسال OTP بزنید
  };

  const onOtpSubmit = (data) => {
    console.log("تایید OTP:", data.otp, "برای شماره:", phone);
    // تایید OTP و ثبت نام
  };

  const onSwitchToLogin = () => {
    navigate("/login");
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-100 p-4 md:p-10 bg-[url('/tool-pattern.svg')] bg-repeat">
      <div className="w-full max-w-6xl bg-white/60 backdrop-blur-xl rounded-3xl shadow-2xl border border-white/30 flex flex-col md:flex-row overflow-hidden min-h-[600px]">
        {/* تصویر سمت چپ */}
        <div className="hidden md:block w-1/2 bg-[url('/industry.jpg')] bg-cover bg-center" />

        {/* فرم سمت راست */}
        <div className="w-full md:w-1/2 p-8 flex flex-col justify-center">
          <h2 className="text-3xl font-semibold text-gray-800 text-center mb-6">
            ثبت نام
          </h2>

          {step === 1 && (
            <form
              onSubmit={handleSubmit(onPhoneSubmit)}
              className="flex flex-col gap-4"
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
                  className="w-full pl-4 pr-3 py-2 rounded-lg border border-gray-300 bg-white/70 text-gray-800 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-gray-800 transition text-sm text-right"
                  dir="rtl"
                />
                {errors.phone && (
                  <p className="text-red-500 text-xs mt-1">
                    {errors.phone.message}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="bg-black text-white py-2 rounded-lg font-semibold hover:opacity-90 active:scale-95 transition disabled:opacity-50 disabled:cursor-not-allowed text-sm"
              >
                ارسال کد تایید
              </button>

              <button
                type="button"
                onClick={onSwitchToLogin}
                className="mt-4 text-right text-sm text-gray-600 hover:text-gray-900"
              >
                بازگشت به صفحه ورود
              </button>
            </form>
          )}

          {step === 2 && (
            <form
              onSubmit={handleSubmit(onOtpSubmit)}
              className="flex flex-col gap-4"
            >
              <p className="text-center mb-4 text-gray-700 text-sm">
                کد تایید برای شماره {phone} ارسال شد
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
                  className="w-full pl-4 pr-3 py-2 rounded-lg border border-gray-300 bg-white/70 text-gray-800 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-gray-800 transition text-sm text-right"
                  dir="rtl"
                />
                {errors.otp && (
                  <p className="text-red-500 text-xs mt-1">
                    {errors.otp.message}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="bg-black text-white py-2 rounded-lg font-semibold hover:opacity-90 active:scale-95 transition disabled:opacity-50 disabled:cursor-not-allowed text-sm"
              >
                تایید و ثبت نام
              </button>

              <button
                type="button"
                onClick={() => setStep(1)}
                className="mt-4 text-right text-sm text-gray-600 hover:text-gray-900"
              >
                ارسال مجدد شماره موبایل
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
