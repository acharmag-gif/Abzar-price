import React, { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Gauge, ShoppingCart, Users, Settings, Menu } from "lucide-react";

const navItems = [
  { label: "داشبورد", href: "/", icon: Gauge },
  { label: "محصولات", href: "/products", icon: ShoppingCart },
  { label: "کاربران", href: "/users", icon: Users },
  { label: "تنظیمات", href: "/settings", icon: Settings },
];

export default function Sidebar() {
  const [open, setOpen] = useState(true);
  const location = useLocation();

  return (
    <>
      {/* Sidebar دسکتاپ */}
      <aside
        className={`hidden md:block h-screen bg-white shadow-sm border-gray-200 select-none transition-all duration-300 ease-in-out ${
          open ? "w-48" : "w-14"
        } overflow-hidden`}
      >
        <ul>
          <li
            onClick={() => setOpen(!open)}
            className="flex items-center h-14 px-4 gap-3 font-semibold text-zinc-700 hover:bg-neutral-100 hover:text-black cursor-pointer transition-colors"
          >
            <Menu className="min-w-[24px]" />
            <span
              className={`transition-opacity duration-300 ${
                open ? "opacity-100 ml-1" : "opacity-0 ml-0"
              } whitespace-nowrap`}
            >
              Abzar Price
            </span>
          </li>

          {navItems.map(({ label, href, icon: Icon }) => (
            <li key={label}>
              <Link
                to={href}
                className={`flex items-center h-14 px-4 gap-3 font-semibold ${
                  location.pathname === href
                    ? "bg-neutral-100 text-black"
                    : "text-zinc-700 hover:bg-neutral-100 hover:text-black"
                } transition-colors`}
              >
                <Icon className="min-w-[24px]" />
                <span
                  className={`transition-opacity duration-300 ${
                    open ? "opacity-100 ml-1" : "opacity-0 ml-0"
                  } whitespace-nowrap`}
                >
                  {label}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </aside>

      {/* نوار پایین موبایل */}
      <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 flex justify-around items-center h-14 md:hidden z-50">
        {navItems.map(({ label, href, icon: Icon }) => (
          <Link
            key={label}
            to={href}
            className={`flex flex-col items-center justify-center text-xs ${
              location.pathname === href
                ? "text-black"
                : "text-zinc-700 hover:text-black"
            }`}
          >
            <Icon className="w-6 h-6" />
            <span>{label}</span>
          </Link>
        ))}
      </nav>
    </>
  );
}
