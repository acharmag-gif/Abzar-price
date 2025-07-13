import React from "react";

export default function Loading() {
  return (
    <div
      className="
        fixed top-0 left-0
        w-screen h-screen
        bg-white/10
        backdrop-blur-md
        flex justify-center items-center
        z-[9999]
      "
    >
      <span
        className="animate-spin rounded-full border-8 border-t-8 border-primary border-t-transparent"
      ></span>
    </div>
  );
}
