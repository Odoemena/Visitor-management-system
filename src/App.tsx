import { useState } from "react";
import { TabletCheckIn } from "./components/TabletCheckIn";
import { FrontDeskDashboard } from "./components/FrontDeskDashboard";
import { AdminPanel } from "./components/AdminPanel";
import { Monitor, Settings, Tablet } from "lucide-react";
import logo from "./assets/fmdq-logo 2.png";

type View = "home" | "tablet" | "frontdesk" | "admin";

export default function App() {
  const [currentView, setCurrentView] = useState<View>("home");

  const goHome = () => setCurrentView("home");

  // ---------- VIEW SWITCH ----------
  if (currentView === "tablet") {
    return <TabletCheckIn onBack={goHome} />;
  }

  if (currentView === "frontdesk") {
    return <FrontDeskDashboard onBack={goHome} />;
  }

  if (currentView === "admin") {
    return <AdminPanel onBack={goHome} />;
  }

  // ---------- HOME (UI updated only) ----------
  return (
    <div className="min-h-screen bg-gradient-to-br from-[#1D326D] to-[#0f1f4d] flex items-center justify-center p-8">
      <div className="max-w-5xl w-full">
        {/* Header */}
        <div className="text-center mb-12">
          <div className="flex justify-center mb-6">
            <div className="bg-white rounded-xl px-6 py-3 shadow">
              <img src={logo} alt="FMDQ Logo" className="h-12 w-auto" />
            </div>
          </div>

          <h1 className="text-white text-3xl font-semibold">
            Visitor Management System
          </h1>
          <p className="text-[#969698] mt-2">
            FMDQ Enterprise Visitor Workflow Platform
          </p>
        </div>

        {/* Modules */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {/* Tablet */}
          <button
            onClick={() => setCurrentView("tablet")}
            className="bg-white rounded-2xl p-8 shadow-lg hover:shadow-2xl transition group border-t-4 transform hover:scale-105 border-[#CC9333] text-left"
          >
            <div className="w-14 h-14 bg-[#1D326D]/10 rounded-xl flex items-center justify-center mb-4">
              <Tablet className="text-[#1D326D]" />
            </div>
            <h2 className="text-[#1D326D] text-xl mb-2">Visitor Check-In</h2>
            <p className="text-[#969698]">
              Self-service kiosk for visitor registration
            </p>
          </button>

          {/* Front Desk */}
          <button
            onClick={() => setCurrentView("frontdesk")}
            className="bg-white rounded-2xl p-8 shadow-lg hover:shadow-2xl transition group border-t-4 transform hover:scale-105 border-[#CC9333] text-left"
          >
            <div className="w-14 h-14 bg-[#1D326D]/10 rounded-xl flex items-center justify-center mb-4">
              <Monitor className="text-[#1D326D]" />
            </div>
            <h2 className="text-[#1D326D] text-xl mb-2">Front Desk</h2>
            <p className="text-[#969698]">
              Approve and manage incoming visitors
            </p>
          </button>

          {/* Admin */}
          <button
            onClick={() => setCurrentView("admin")}
            className="bg-white rounded-2xl p-8 shadow-lg hover:shadow-2xl transition group border-t-4 transform hover:scale-105 border-[#CC9333] text-left"
          >
            <div className="w-14 h-14 bg-[#1D326D]/10 rounded-xl flex items-center justify-center mb-4">
              <Settings className="text-[#1D326D]" />
            </div>
            <h2 className="text-[#1D326D] text-xl mb-2">Admin Panel</h2>
            <p className="text-[#969698]">Configure system and Audit log</p>
          </button>
        </div>
      </div>
    </div>
  );
}
