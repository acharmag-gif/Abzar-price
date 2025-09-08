// src/components/Sidebar.jsx
import React, { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  Gauge,
  ShoppingCart,
  Users,
  Settings,
  Menu,
  ChevronDown,
  Building2,
  LucideFileOutput,
  User2Icon,
  CircleDollarSign
} from "lucide-react";

const navItems = [
  { label: "داشبورد", href: "/dashboard", icon: Gauge },
  { label: "محصولات", href: "/products", icon: ShoppingCart },
  { label: "مدیریت قیمت", href: "/PriceReview", icon: CircleDollarSign },
  { label: "لیست شرکت", href: "/create-price-list", icon: Building2 },
  { label: "لیست همکار", href: "/PartnerInventory", icon: User2Icon },
  { label: "کاربران", href: "/users", icon: Users },
  {
    label: "تنظیمات",
    icon: Settings,
    children: [
      { label: "مدیریت سایت‌ها", href: "/settings/sites", icon: Building2 },
      {
        label: "استخراج قیمت",
        href: "/settings/SelectorConfig",
        icon: LucideFileOutput,
      },
    ],
  },
];

export default function Sidebar() {
  const [open, setOpen] = useState(true);
  const [expanded, setExpanded] = useState({});
  const location = useLocation();

  const toggleExpand = (label) => {
    setExpanded((prev) => ({ ...prev, [label]: !prev[label] }));
  };

  // کمک‌تابع برای active بودن (شروع مسیر هم قبول شود)
  const isPathActive = (href) => {
    if (!href) return false;
    return (
      location.pathname === href || location.pathname.startsWith(href + "/")
    );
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
          const isChildActive = children?.some((child) =>
            isPathActive(child.href)
          );
          const isActive = isPathActive(href) || isChildActive;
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

              {/* زیرمجموعه‌ها */}
              {children && isExpanded && open && (
                <ul>
                  {children.map(
                    ({
                      label: childLabel,
                      href: childHref,
                      icon: ChildIcon,
                    }) => {
                      const isChildCurrent = isPathActive(childHref);
                      return (
                        <li key={childLabel}>
                          <Link
                            to={childHref}
                            className={`flex items-center h-14 px-4 gap-3 transition-colors cursor-pointer ${
                              isChildCurrent
                                ? "bg-neutral-100 text-black"
                                : "text-zinc-700 hover:bg-neutral-100 hover:text-black"
                            }`}
                          >
                            {ChildIcon && (
                              <ChildIcon className="min-w-[24px]" />
                            )}
                            <span
                              className={`${
                                open ? "ml-1 opacity-100" : "opacity-0"
                              } transition-opacity whitespace-nowrap`}
                            >
                              {childLabel}
                            </span>
                          </Link>
                        </li>
                      );
                    }
                  )}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </aside>
  );
}
