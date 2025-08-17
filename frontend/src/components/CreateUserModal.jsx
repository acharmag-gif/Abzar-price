import React from "react";
import { XCircle, Save, UserPlus } from "lucide-react";
import toast from "react-hot-toast";
import axios from "../utils/axiosInstance";

const CreateUserModal = ({ isSuperAdmin, onCancel, onCreated }) => {
  const [submitting, setSubmitting] = React.useState(false);
  const [formData, setFormData] = React.useState({
    username: "",
    email: "",
    password: "",
    password2: "",
    role: "user",
    first_name: "",
    last_name: "",
  });

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const validate = () => {
    if (!formData.username || !formData.email) {
      toast.error("نام کاربری و ایمیل الزامی است");
      return false;
    }
    if (formData.password.length < 6) {
      toast.error("رمز عبور باید حداقل ۶ کاراکتر باشد");
      return false;
    }
    if (formData.password !== formData.password2) {
      toast.error("تکرار رمز عبور مطابقت ندارد");
      return false;
    }
    if (!["user", "vendor", "admin", "superadmin"].includes(formData.role)) {
      toast.error("نقش انتخاب‌شده معتبر نیست");
      return false;
    }
    // محدودیت فقط برای ساخت superadmin
    if (formData.role === "superadmin" && !isSuperAdmin) {
      toast.error("فقط سوپرادمین می‌تواند کاربر با نقش سوپرادمین بسازد");
      return false;
    }
    return true;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    setSubmitting(true);
    try {
      const payload = {
        username: formData.username,
        email: formData.email,
        password: formData.password,
        first_name: formData.first_name || "",
        last_name: formData.last_name || "",
        role: formData.role,
      };

      // admin و superadmin از /create-admin/ ساخته شوند
      if (formData.role === "admin" || formData.role === "superadmin") {
        await axios.post("/create-admin/", payload);
      } else {
        // user / vendor
        await axios.post("/signup/", payload);
      }

      toast.success("کاربر با موفقیت ایجاد شد");
      onCreated?.();
    } catch (error) {
      const msg =
        error.response?.data?.detail ||
        error.response?.data?.error ||
        error.response?.data?.message ||
        error.message;
      toast.error(`ایجاد کاربر ناموفق بود: ${msg}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 bg-opacity-50 flex items-center justify-center z-50 animate-in fade-in duration-300">
      <div className="bg-base-100 p-6 rounded-box shadow-lg w-full max-w-md animate-in zoom-in duration-300">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-xl font-semibold flex items-center gap-2">
            <UserPlus className="h-6 w-6 text-primary" /> ایجاد کاربر جدید
          </h2>
          <button onClick={onCancel} className="btn btn-ghost btn-sm">
            <XCircle className="h-5 w-5 text-error" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block">
            نام کاربری:
            <input
              type="text"
              name="username"
              value={formData.username}
              onChange={handleChange}
              className="input input-bordered w-full mt-1"
              required
            />
          </label>

          <label className="block">
            ایمیل:
            <input
              type="email"
              name="email"
              value={formData.email}
              onChange={handleChange}
              className="input input-bordered w-full mt-1"
              required
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block">
              نام:
              <input
                type="text"
                name="first_name"
                value={formData.first_name}
                onChange={handleChange}
                className="input input-bordered w-full mt-1"
              />
            </label>
            <label className="block">
              نام خانوادگی:
              <input
                type="text"
                name="last_name"
                value={formData.last_name}
                onChange={handleChange}
                className="input input-bordered w-full mt-1"
              />
            </label>
          </div>

          <label className="block">
            نقش:
            <select
              name="role"
              value={formData.role}
              onChange={handleChange}
              className="select select-bordered w-full mt-1"
              required
            >
              <option value="user">کاربر (User)</option>
              <option value="vendor">همکار (Vendor)</option>
              <option value="admin">مدیر (Admin)</option>
              <option value="superadmin" disabled={!isSuperAdmin}>
                سوپرادمین (Superadmin)
              </option>
            </select>
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block">
              رمز عبور:
              <input
                type="password"
                name="password"
                value={formData.password}
                onChange={handleChange}
                className="input input-bordered w-full mt-1"
                required
                minLength={6}
              />
            </label>
            <label className="block">
              تکرار رمز عبور:
              <input
                type="password"
                name="password2"
                value={formData.password2}
                onChange={handleChange}
                className="input input-bordered w-full mt-1"
                required
                minLength={6}
              />
            </label>
          </div>

          <div className="flex gap-2 pt-2">
            <button
              type="submit"
              className="btn btn-primary flex-1 gap-2 disabled:opacity-60"
              disabled={submitting}
            >
              <Save className="h-5 w-5" />
              {submitting ? "در حال ایجاد..." : "ایجاد کاربر"}
            </button>
            <button
              type="button"
              onClick={onCancel}
              className="btn btn-ghost flex-1"
              disabled={submitting}
            >
              انصراف
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default CreateUserModal;
