// src/layout/MainLayout.jsx
import NavBar from "../component/NavBar";
import Footer from "../component/Footer";
import Sidebar from "../component/Sidebar";
import { Outlet } from "react-router-dom";

export default function MainLayout() {

  return (
    <div className="flex flex-col h-screen relative">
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
