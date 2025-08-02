import React, { useEffect } from "react";
import { useNavigate, useLocation, Outlet } from "react-router-dom";

export default function AppWrapper() {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const accessToken = localStorage.getItem("accessToken");

    if (
      !accessToken &&
      location.pathname !== "/login" &&
      location.pathname !== "/signup"
    ) {
      navigate("/login");
    }
  }, [navigate, location]);

  return <Outlet />;
}
