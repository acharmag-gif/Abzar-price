// src/App.jsx
import React, { useEffect } from "react";
import { useDispatch } from "react-redux";
import { initialize } from "./redux/authSlice";
import { RouterProvider } from "react-router-dom";
import router from "./router/router";

export default function App() {
  const dispatch = useDispatch();

  useEffect(() => {
    dispatch(initialize());
  }, [dispatch]);

  return <RouterProvider router={router} />;
}
