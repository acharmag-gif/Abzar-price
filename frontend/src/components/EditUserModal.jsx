import React from "react";
import { XCircle, Save } from "lucide-react";

const EditUserModal = ({ user, onSave, onCancel }) => {
  const [formData, setFormData] = React.useState({
    id: user.id,
    username: user.username,
    email: user.email,
    role: user.role || "vendor",
    first_name: user.first_name || "",
    last_name: user.last_name || "",
  });

  React.useEffect(() => {
    setFormData({
      id: user.id,
      username: user.username,
      email: user.email,
      role: user.role || "vendor",
      first_name: user.first_name || "",
      last_name: user.last_name || "",
    });
  }, [user]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    onSave({ ...formData, [name]: value }, false); // به‌روزرسانی بدون ارسال
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave(formData, true); // ارسال به سرور
  };

  return (
    <div className="fixed inset-0 bg-black/50 bg-opacity-50 flex items-center justify-center z-50 animate-in fade-in duration-300">
      <div className="bg-base-100 p-6 rounded-box shadow-lg w-full max-w-md animate-in zoom-in duration-300">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-xl font-semibold flex items-center gap-2">
            <Save className="h-6 w-6 text-primary" /> ویرایش نقش کاربر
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
          <label className="block">
            نقش:
            <select
              name="role"
              value={formData.role}
              onChange={handleChange}
              className="select select-bordered w-full mt-1 focus:ring-2 focus:ring-primary transition-all duration-300"
              required
            >
              <option value="user">کاربر (User)</option>
              <option value="vendor">همکار (Vendor)</option>
              <option value="admin">مدیر (Admin)</option>
              <option value="superadmin">سوپرادمین (Superadmin)</option>
            </select>
          </label>
          <div className="flex gap-2">
            <button
              type="submit"
              className="btn btn-primary flex-1 hover:scale-105 transition-transform duration-200"
            >
              ذخیره
            </button>
            <button
              type="button"
              onClick={onCancel}
              className="btn btn-ghost flex-1 hover:scale-105 transition-transform duration-200"
            >
              لغو
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default EditUserModal;
