import React, { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Gauge, ShoppingCart, Users, Settings, Menu, ChevronDown } from "lucide-react";

const navItems = [
  { label: "داشبورد", href: "/", icon: Gauge },
  {
    label: "محصولات",
    icon: ShoppingCart,
    href: "/products",
    children: [
      { label: "قیمت گذاری", href: "/products/settings" },
      { label: "تاریخچه قیمت", href: "/products/history" },
    ],
  },
  { label: "کاربران", href: "/users", icon: Users },
  { label: "تنظیمات", href: "/settings", icon: Settings },
];

export default function Sidebar() {
  const [open, setOpen] = useState(true);
  const [expanded, setExpanded] = useState({});
  const location = useLocation();

  const toggleExpand = (label) => {
    setExpanded((prev) => ({
      ...prev,
      [label]: !prev[label],
    }));
  };

  return (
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

        {navItems.map(({ label, href, icon: Icon, children }) => {
          const isChildActive = children?.some(
            (child) => location.pathname === child.href
          );
          const isActive = location.pathname === href || isChildActive;
          const isExpanded = expanded[label];

          return (
            <li key={label}>
              <div
                className={`flex items-center h-14 px-4 gap-3 font-semibold transition-colors cursor-pointer ${
                  isActive
                    ? "bg-neutral-100 text-black"
                    : "text-zinc-700 hover:bg-neutral-100 hover:text-black"
                }`}
                onClick={() => (children ? toggleExpand(label) : null)}
              >
                <Icon className="min-w-[24px]" />
                {children ? (
                  <div className="flex-1 flex items-center justify-between select-none">
                    <span
                      className={`${
                        open ? "ml-1 opacity-100" : "opacity-0"
                      } transition-opacity whitespace-nowrap`}
                    >
                      {label}
                    </span>
                    {open && (
                      <ChevronDown
                        className={`transition-transform duration-300 ${
                          isExpanded ? "rotate-180" : ""
                        }`}
                        size={16}
                      />
                    )}
                  </div>
                ) : (
                  <Link
                    to={href}
                    className={`flex-1 transition-opacity duration-300 ${
                      open ? "ml-1 opacity-100" : "opacity-0"
                    } whitespace-nowrap`}
                  >
                    {label}
                  </Link>
                )}
              </div>

              {/* زیرمنوها */}
              <div
                className={`transition-all overflow-hidden duration-300 ease-in-out ${
                  isExpanded && open ? "max-h-40" : "max-h-0"
                }`}
              >
                {children && (
                  <ul>
                    {children.map(({ label: childLabel, href: childHref }) => (
                      <li key={childLabel}>
                        <Link
                          to={childHref}
                          className={`block h-12 px-4 pl-6 text-sm font-bold text-zinc-700 leading-[48px] transition-colors ${
                            location.pathname === childHref
                              ? "bg-neutral-100 text-black font-semibold"
                              : "text-zinc-600 hover:bg-neutral-100 hover:text-black active:text-black"
                          }`}
                        >
                          {childLabel}
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </aside>
  );
}
