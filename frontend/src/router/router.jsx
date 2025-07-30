import { createBrowserRouter } from "react-router-dom";
import RootLayout from "../layouts/RootLayout";

// صفحات
import Dashboard from "../page/Dashboard";
import ProductDetail from "../page/ProductDetail";
import Products from "../page/Products";
import Users from "../page/Users";
import Settings from "../page/Settings";
import NotFound from "../page/NotFound";
import CompanyPriceList from "../page/CompanyPriceList";
import CreatePriceList from "../page/CreatePriceList";

const router = createBrowserRouter([
  {
    path: "/",
    element: <RootLayout />,
    children: [
      { index: true, element: <Dashboard /> },
      { path: "create-price-list", element: <CompanyPriceList /> },
      { path: "products/:id", element: <ProductDetail /> },
      { path: "products", element: <Products /> },
      { path: "users", element: <Users /> },
      { path: "settings", element: <Settings /> },
      { path: "*", element: <NotFound /> },
      { path: "create-price-list/:brandId", element: <CreatePriceList /> },
    ],
  },
]);

export default router;
