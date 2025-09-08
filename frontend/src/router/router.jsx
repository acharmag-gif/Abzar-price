// src/router/router.jsx
import { createBrowserRouter, Navigate } from "react-router-dom";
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
import PartnerInventory from "../page/PartnerInventory";
import MirrorDashboard from "../components/dashboard/admin/MirrorDashboard";
import AdminSummary from "../components/dashboard/admin/AdminSummary";
import MirrorChangeLogs from "../components/dashboard/admin/MirrorChangeLogs";
import PriceReview from "../page/PriceReview"

const router = createBrowserRouter([
  { path: "/login", element: <LoginForm /> },
  { path: "/register", element: <Signup /> },

  {
    element: <ProtectedRoute />,
    children: [
      {
        path: "/",
        element: <RootLayout />,
        children: [
          { index: true, element: <Navigate to="dashboard" replace /> },

          // صفحات عمومی پنل
          { path: "dashboard", element: <Dashboard /> },
          { path: "products", element: <Products /> },
          { path: "products/:id", element: <ProductDetail /> },
          { path: "users", element: <Users /> },
          { path: "settings", element: <Settings /> },
          { path: "settings/SelectorConfig", element: <SelectorConfigPage /> },
          { path: "settings/sites", element: <SitesSettings /> },
          { path: "create-price-list", element: <CompanyPriceList /> },
          { path: "create-price-list/:brandId", element: <CreatePriceList /> },
          { path: "PartnerInventory", element: <PartnerInventory /> },
          { path: "PriceReview", element: <PriceReview /> },

          // داشبورد میرور (زیرمجموعه با Outlet)
          {
            path: "admin/mirror",
            element: <MirrorDashboard />,
            children: [
              { index: true, element: <Navigate to="pendings" replace /> },
              { path: "pendings", element: <AdminSummary /> },
              { path: "logs", element: <MirrorChangeLogs /> },
            ],
          },
        ],
      },
    ],
  },

  { path: "*", element: <NotFound /> },
]);

export default router;
