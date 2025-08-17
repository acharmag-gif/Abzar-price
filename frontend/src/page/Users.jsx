import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import toast, { Toaster } from "react-hot-toast";
import axios from "../utils/axiosInstance";
import { Search, Edit, UserPlus } from "lucide-react";
import EditUserModal from "../components/EditUserModal";
import CreateUserModal from "../components/CreateUserModal";

// نوار جستجو
const SearchBar = ({ filterText, onFilterChange }) => (
  <div className="relative mb-6 max-w-md w-full animate-in fade-in zoom-in duration-500">
    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-5 w-5 text-gray-400" />
    <input
      type="text"
      placeholder="جستجو بر اساس نام کاربری یا ایمیل..."
      className="input input-bordered w-full pl-10 pr-4 py-2 rounded-lg focus:ring-2 focus:ring-primary transition-all duration-300 ease-in-out"
      value={filterText}
      onChange={(e) => onFilterChange(e.target.value)}
    />
  </div>
);

// لیست کاربران
const UserList = ({ users, onEdit, isSuperAdmin }) => (
  <ul className="w-full max-w-4xl bg-base-200 rounded-box shadow-md divide-y divide-base-300 animate-in slide-in-from-bottom duration-700">
    {users.length === 0 ? (
      <li className="p-4 text-center text-gray-500">هیچ کاربری یافت نشد.</li>
    ) : (
      users.map((user) => (
        <li
          key={user.id}
          className="flex items-center gap-4 p-4 hover:bg-base-300 hover:scale-[1.01] transition-all duration-300 ease-in-out"
        >
          <div className="flex-grow min-w-0">
            <p className="font-semibold truncate">{user.username}</p>
            <p className="text-sm text-gray-500 truncate">{user.email}</p>
            <p className="text-xs text-gray-400 capitalize">نقش: {user.role}</p>
          </div>
          {isSuperAdmin && (
            <button
              className="btn btn-sm btn-primary flex-shrink-0 hover:scale-105 transition-transform duration-200"
              onClick={() => onEdit(user)}
            >
              <Edit className="h-4 w-4" /> ویرایش
            </button>
          )}
        </li>
      ))
    )}
  </ul>
);

const Users = () => {
  const [filterText, setFilterText] = useState("");
  const [editingUser, setEditingUser] = useState(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [formData, setFormData] = useState({
    id: "",
    username: "",
    email: "",
    role: "",
    first_name: "",
    last_name: "",
  });

  const queryClient = useQueryClient();

  const isSuperAdmin =
    JSON.parse(localStorage.getItem("user"))?.role === "superadmin";

  // گرفتن کاربران
  const { data: users = [], isLoading } = useQuery({
    queryKey: ["users"],
    queryFn: async () => {
      const res = await axios.get("/users/", {
        headers: { "Cache-Control": "no-cache" },
      });
      return res.data;
    },
    onError: () => toast.error("خطا در دریافت کاربران"),
  });

  // تغییر نقش
  const mutation = useMutation({
    mutationFn: (updatedUser) =>
      axios.patch(`/users/${updatedUser.id}/role/`, updatedUser),
    onSuccess: () => {
      toast.success("کاربر با موفقیت ویرایش شد");
      queryClient.invalidateQueries({ queryKey: ["users"] });
      setEditingUser(null);
      setFormData({
        id: "",
        username: "",
        email: "",
        role: "",
        first_name: "",
        last_name: "",
      });
    },
    onError: (error) => {
      toast.error(
        `خطا در ذخیره اطلاعات: ${error.response?.data?.error || error.message}`
      );
    },
  });

  const filteredUsers = users.filter(
    (u) =>
      u.username.toLowerCase().includes(filterText.toLowerCase()) ||
      u.email.toLowerCase().includes(filterText.toLowerCase())
  );

  const startEdit = (user) => {
    if (!isSuperAdmin) {
      toast.error("فقط سوپرادمین می‌تواند کاربران را ویرایش کند.");
      return;
    }
    setEditingUser(user);
    setFormData({
      id: user.id,
      username: user.username,
      email: user.email,
      role: user.role || "vendor",
      first_name: user.first_name || "",
      last_name: user.last_name || "",
    });
  };

  const cancelEdit = () => {
    setEditingUser(null);
    setFormData({
      id: "",
      username: "",
      email: "",
      role: "",
      first_name: "",
      last_name: "",
    });
  };

  const saveUser = (user, submit = false) => {
    if (submit) {
      if (!user.role) {
        toast.error("لطفا نقش را انتخاب کنید");
        return;
      }
      if (!["vendor", "admin", "superadmin", "user"].includes(user.role)) {
        toast.error("نقش انتخاب‌شده نامعتبر است");
        return;
      }
      mutation.mutate(user);
    } else {
      setFormData(user);
    }
  };

  const handleCreated = () => {
    queryClient.invalidateQueries({ queryKey: ["users"] });
    setShowCreateModal(false);
  };

  return (
    <div className="p-6 max-w-4xl mx-auto min-h-screen bg-base-100">
      <Toaster position="bottom-right" />
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-3xl font-bold text-primary">لیست کاربران</h1>

        {isSuperAdmin && (
          <button
            className="btn btn-primary gap-2 hover:scale-105 transition-transform duration-200"
            onClick={() => setShowCreateModal(true)}
          >
            <UserPlus className="h-5 w-5" />
            ایجاد کاربر
          </button>
        )}
      </div>

      <SearchBar filterText={filterText} onFilterChange={setFilterText} />

      {isLoading ? (
        <div className="text-center animate-pulse text-gray-500">
          در حال بارگذاری...
        </div>
      ) : (
        <UserList
          users={filteredUsers}
          onEdit={startEdit}
          isSuperAdmin={isSuperAdmin}
        />
      )}

      {editingUser && (
        <EditUserModal
          user={formData}
          onSave={saveUser}
          onCancel={cancelEdit}
        />
      )}

      {showCreateModal && (
        <CreateUserModal
          isSuperAdmin={isSuperAdmin}
          onCancel={() => setShowCreateModal(false)}
          onCreated={handleCreated}
        />
      )}
    </div>
  );
};

export default Users;
