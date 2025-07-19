import { createBrowserRouter } from "react-router-dom";
import RootLayout from "../layouts/RootLayout";

// صفحات
import Dashboard from "../page/Dashboard";
import ProductDetail from "../page/ProductDetail";
import ProductSettings from "../page/ProductSettings"; // اضافه کن
import ProductHistory from "../page/ProductHistory"; // اضافه کن
import Users from "../page/Users";
import Settings from "../page/Settings";
import NotFound from "../page/NotFound";

const router = createBrowserRouter([
  {
    path: "/",
    element: <RootLayout />,
    children: [
      { index: true, element: <Dashboard /> },
      { path: "products/:id", element: <ProductDetail /> },
      { path: "products/settings", element: <ProductSettings /> },  // اینجا اضافه شد
      { path: "products/history", element: <ProductHistory /> },    // اینجا اضافه شد
      { path: "users", element: <Users /> },
      { path: "settings", element: <Settings /> },
      { path: "*", element: <NotFound /> },
    ],
  },
]);

export default router;
