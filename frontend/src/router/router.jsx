// src/router/router.jsx
import { createBrowserRouter } from "react-router-dom";
import RootLayout from "../layouts/RootLayout";

// صفحات
import Dashboard from "../page/Dashboard";
import Products from "../page/Products";
import ProductDetail from "../page/ProductDetail";
import Users from "../page/Users";
import Settings from "../page/Settings";
import NotFound from "../page/NotFound"; // صفحه 404 اختیاری

const router = createBrowserRouter([
  {
    path: "/",
    element: <RootLayout />,
    children: [
      { index: true, element: <Dashboard /> }, // مسیر اصلی "/"
      { path: "products", element: <Products /> },
      { path: "products/:id", element: <ProductDetail /> },
      { path: "users", element: <Users /> },
      { path: "settings", element: <Settings /> },
      { path: "*", element: <NotFound /> }, // اختیاری
    ],
  },
]);

export default router;
