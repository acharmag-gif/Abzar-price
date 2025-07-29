import { createBrowserRouter } from "react-router-dom";
import RootLayout from "../layouts/RootLayout";

// صفحات
import Dashboard from "../page/Dashboard";
import ProductDetail from "../page/ProductDetail";
import Products from "../page/Products";
import CompanyPriceListPage from "../page/BrandPricesPage"; 
import Users from "../page/Users";
import Settings from "../page/Settings";
import NotFound from "../page/NotFound";
import CreatePriceListPage from "../page/CreatePriceListPage";

const router = createBrowserRouter([
  {
    path: "/",
    element: <RootLayout />,
    children: [
      { index: true, element: <Dashboard /> },
      { path: "products/:id", element: <ProductDetail /> },
      { path: "products", element: <Products /> },
      { path: "companies", element: <CompanyPriceListPage /> },
      { path: "users", element: <Users /> },
      { path: "settings", element: <Settings /> },
      { path: "create-price-list", element: <CreatePriceListPage /> },
      { path: "*", element: <NotFound /> },
    ],
  },
]);

export default router;
