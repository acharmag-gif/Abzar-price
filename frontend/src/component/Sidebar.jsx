import React from "react";
import { Link } from "react-router-dom";

function Sidebar() {
  return (
    <ul className="menu rounded-box w-1/6 shadow-sm h-screen">
      <li>
        <Link to="/">
          <p className="h-10 font-bold text-lg flex items-center">داشبورد</p>
        </Link>
      </li>
      <li>
        <Link to="/scraping">
          <p className="h-10 font-bold text-lg flex items-center">
            استخراج قیمت
          </p>
        </Link>
      </li>
      <li>
        <Link to="/addscraper">
          <p className="h-10 font-bold text-lg flex items-center">
            افزودن الگو
          </p>
        </Link>
      </li>
    </ul>
  );
}

export default Sidebar;
