import { createBrowserRouter } from "react-router-dom";
import RootLayout from "../layouts/RootLayout";
import Dashboard from "../page/Dashboard";
import ProductDetail from "../page/ProductDetail";
import Products from "../page/Products";
import Users from "../page/Users";
import Settings from "../page/Settings";
import NotFound from "../page/NotFound";
import CompanyPriceList from "../page/CompanyPriceList";
import CreatePriceList from "../page/CreatePriceList";
import SitesSettings from "../page/SitesSettings";
import LoginForm from "../page/Login";
import Signup from "../page/signup";
import ProtectedRoute from "../utils/ProtectedRoute";
import SelectorConfigPage from "../page/SelectorConfigPage";
import VendorPrices from "../page/VendorPrices";

const router = createBrowserRouter([
  {
    path: "/login",
    element: <LoginForm />,
  },
  { path: "*", element: <NotFound /> },
  {
    path: "/register",
    element: <Signup />,
  },
  {
    element: <ProtectedRoute />,
    children: [
      {
        path: "/",
        element: <RootLayout />,
        children: [
          { path: "dashboard", element: <Dashboard /> },
          { path: "products", element: <Products /> },
          { path: "products/:id", element: <ProductDetail /> },
          { path: "users", element: <Users /> },
          { path: "settings", element: <Settings /> },
          { path: "settings/SelectorConfig", element: <SelectorConfigPage /> },
          { path: "settings/sites", element: <SitesSettings /> },
          { path: "create-price-list", element: <CompanyPriceList /> },
          { path: "create-price-list/:brandId", element: <CreatePriceList /> },
          { path: "VendorPrices", element: <VendorPrices /> },
        ],
      },
    ],
  },
]);

export default router;
