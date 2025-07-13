// src/layout/MainLayout.jsx
import NavBar from "../component/NavBar";
import Footer from "../component/Footer";
import Sidebar from "../component/Sidebar";
import { Outlet } from "react-router-dom";
import Loading from "../component/Loading";
import { useLoading } from "../context/LoadingContext"; // 👈

export default function MainLayout() {
  const { loading } = useLoading(); // 👈

  return (
    <div className="flex flex-col h-screen relative">
      {loading && <Loading />} {/* 👈 لودینگ کلی */}

      <NavBar />
      <div className="flex flex-1 overflow-hidden">
        <Sidebar />
        <main className="flex-1 overflow-y-auto w-full p-4">
          <Outlet />
        </main>
      </div>
      <Footer />
    </div>
  );
}
