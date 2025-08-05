import React, { useState, useEffect } from "react";
import { User } from "lucide-react";
import { useNavigate } from "react-router-dom";

export default function Navbar() {
  const [user, setUser] = useState(null);
  const navigate = useNavigate();

  useEffect(() => {
    const userData = localStorage.getItem("user");
    if (userData) {
      try {
        setUser(JSON.parse(userData));
      } catch {
        setUser(null);
      }
    }
  }, []);

  const handleLogout = () => {
    localStorage.removeItem("accessToken");
    localStorage.removeItem("refreshToken");
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    navigate("/login");
  };

  return (
    <nav className="flex items-center justify-end bg-white px-4 md:px-10 py-2 shadow-md sticky top-0 z-50">
      <div className="dropdown dropdown-end">
        {/* toggle */}
        <label tabIndex={0} className="btn btn-ghost flex items-center gap-2 cursor-pointer">
          <User className="text-zinc-700 hover:text-black transition-colors duration-200" size={20} />
          <span className="font-medium text-gray-700 select-text whitespace-nowrap">
            {user?.username || user?.first_name || "کاربر"}
          </span>
        </label>

        {/* dropdown menu */}
        <ul
          tabIndex={0}
          className="dropdown-content menu p-2 shadow bg-white rounded-box w-48 mt-2 border border-gray-200"
        >
          <li>
            <button
              onClick={() => navigate("/settings")}
              className="text-gray-700 hover:bg-gray-100"
            >
              تنظیمات کاربری
            </button>
          </li>
          <li>
            <button onClick={handleLogout} className="text-red-600 hover:bg-red-100">
              خروج
            </button>
          </li>
        </ul>
      </div>
    </nav>
  );
}
