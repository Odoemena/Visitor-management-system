import type { ReactNode } from "react";
import bgImg from "../../assets/bg-img.jpg";
import homeBg from "../../assets/homebg.jpg";

export function TabletBackground({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen relative overflow-hidden flex items-center justify-center p-0 md:p-4">
      <div className="absolute inset-0" aria-hidden="true">
        <div
          className="absolute inset-0 bg-center bg-cover"
          style={{ backgroundImage: `url(${bgImg})`, opacity: 0.65 }}
        />
        <div
          className="absolute inset-0 bg-center bg-cover"
          style={{ backgroundImage: `url(${homeBg})`, opacity: 0.1 }}
        />
        <div className="absolute inset-0 bg-gradient-to-br from-[#1D326D]/75 to-[#0f1f4d]/75" />
      </div>
      <div className="relative z-10 w-full flex items-center justify-center">
        {children}
      </div>
    </div>
  );
}
