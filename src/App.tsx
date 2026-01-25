import { useEffect, useState } from "react";
import { TabletCheckIn } from "./components/TabletCheckIn";
import { FrontDeskDashboard } from "./components/FrontDeskDashboard";
import { AdminPanel } from "./components/AdminPanel";
import { Monitor, Settings, Tablet } from "lucide-react";
import logo from "./assets/fmdq-logo 2.png";
import { projectId, publicAnonKey } from "./utils/supabase/info";

type Route = "home" | "tablet" | "frontdesk" | "admin";
type UserRole = "admin" | "front_desk" | "staff" | "security";

interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
}

const parseHashRoute = (): Route => {
  const rawHash = window.location.hash.replace(/^#/, "");
  if (!rawHash) return "home";

  const [pathPart] = rawHash.split("?");
  const path = pathPart.replace(/^\/+/, "");

  if (path === "tablet" || path === "frontdesk" || path === "admin") {
    return path;
  }
  return "home";
};

const canAccessRoute = (route: Route, role: UserRole | null) => {
  if (route === "tablet" || route === "home") return true;
  if (route === "frontdesk") {
    return role === "front_desk" || role === "admin";
  }
  if (route === "admin") {
    return role === "admin";
  }
  return false;
};

const AccessDenied = ({ onBack }: { onBack: () => void }) => {
  return (
    <div className="min-h-screen bg-gradient-to-br from-[#1D326D] to-[#0f1f4d] flex items-center justify-center p-8">
      <div className="max-w-lg w-full bg-white rounded-2xl shadow-lg p-8 text-center">
        <h1 className="text-[#1D326D] text-2xl font-semibold">
          Access Restricted
        </h1>
        <p className="text-gray-600 mt-3">
          You do not have permission to access this module.
        </p>
        <button
          onClick={onBack}
          className="mt-6 px-4 py-2 bg-[#1D326D] text-white rounded-lg hover:bg-[#14285b] transition-colors"
        >
          Back to Home
        </button>
      </div>
    </div>
  );
};

const LoginScreen = ({
  targetRoute,
  onBack,
  onLogin,
  loading,
  error,
}: {
  targetRoute: Route;
  onBack: () => void;
  onLogin: (email: string, password: string) => void;
  loading: boolean;
  error: string;
}) => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#1D326D] to-[#0f1f4d] flex items-center justify-center p-8">
      <div className="max-w-md w-full bg-white rounded-2xl shadow-lg p-8">
        <h1 className="text-[#1D326D] text-2xl font-semibold">
          Sign in to continue
        </h1>
        <p className="text-gray-600 mt-2">
          Access required for {targetRoute === "frontdesk" ? "Front Desk" : "Admin"}.
        </p>

        <div className="mt-6 space-y-4">
          <div>
            <label className="block text-gray-700 mb-2">Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D326D]"
              placeholder="you@company.com"
            />
          </div>
          <div>
            <label className="block text-gray-700 mb-2">Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D326D]"
              placeholder="••••••••"
            />
          </div>
        </div>

        {error ? (
          <div className="mt-4 bg-red-50 text-red-700 text-sm px-3 py-2 rounded">
            {error}
          </div>
        ) : null}

        <div className="mt-6 flex flex-col gap-3">
          <button
            onClick={() => onLogin(email, password)}
            disabled={!email.trim() || !password || loading}
            className="px-4 py-2 bg-[#1D326D] text-white rounded-lg hover:bg-[#14285b] transition-colors disabled:opacity-60"
          >
            {loading ? "Signing in..." : "Sign In"}
          </button>
          <button
            onClick={onBack}
            className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors"
          >
            Back to Home
          </button>
        </div>
      </div>
    </div>
  );
};

export default function App() {
  const [route, setRoute] = useState<Route>(() => parseHashRoute());
  const [user, setUser] = useState<AuthUser | null>(() => {
    const stored = localStorage.getItem("vms_user");
    return stored ? (JSON.parse(stored) as AuthUser) : null;
  });
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState("");

  const apiBaseUrl = `https://${projectId}.supabase.co/functions/v1/server`;

  useEffect(() => {
    const handleHashChange = () => {
      setRoute(parseHashRoute());
    };

    window.addEventListener("hashchange", handleHashChange);
    return () => window.removeEventListener("hashchange", handleHashChange);
  }, []);

  useEffect(() => {
    const loadSession = async () => {
      const token = localStorage.getItem("vms_token");
      if (!token) return;

      try {
        const response = await fetch(`${apiBaseUrl}/auth/session`, {
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
            apikey: publicAnonKey,
          },
        });
        const payload = await response.json();
        if (payload?.user) {
          setUser(payload.user as AuthUser);
          localStorage.setItem("vms_user", JSON.stringify(payload.user));
        }
      } catch (error) {
        console.error("Failed to load session:", error);
      }
    };

    if (!user) {
      loadSession();
    }
  }, [apiBaseUrl, user]);

  const navigate = (next: Route) => {
    window.location.hash = next === "home" ? "" : `/${next}`;
  };

  const handleLogin = async (email: string, password: string) => {
    setAuthLoading(true);
    setAuthError("");
    try {
      const response = await fetch(`${apiBaseUrl}/auth/signin`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${publicAnonKey}`,
          apikey: publicAnonKey,
        },
        body: JSON.stringify({ email, password }),
      });

      const text = await response.text();
      let payload: any = null;
      try {
        payload = text ? JSON.parse(text) : null;
      } catch (error) {
        payload = null;
      }
      if (!response.ok) {
        throw new Error(payload?.error || text || "Failed to sign in");
      }

      const token = payload?.access_token as string | undefined;
      const nextUser = payload?.user as AuthUser | undefined;
      if (!token || !nextUser) {
        throw new Error("Invalid login response");
      }

      localStorage.setItem("vms_token", token);
      localStorage.setItem("vms_user", JSON.stringify(nextUser));
      setUser(nextUser);
    } catch (error) {
      setAuthError(
        error instanceof Error ? error.message : "Failed to sign in",
      );
    } finally {
      setAuthLoading(false);
    }
  };

  // ---------- VIEW SWITCH ----------
  if (route === "tablet") {
    return <TabletCheckIn onBack={() => navigate("home")} />;
  }

  if (route === "frontdesk") {
    if (!user) {
      return (
        <LoginScreen
          targetRoute={route}
          onBack={() => navigate("home")}
          onLogin={handleLogin}
          loading={authLoading}
          error={authError}
        />
      );
    }
    if (!canAccessRoute(route, user.role)) {
      return <AccessDenied onBack={() => navigate("home")} />;
    }
    return <FrontDeskDashboard onBack={() => navigate("home")} />;
  }

  if (route === "admin") {
    if (!user) {
      return (
        <LoginScreen
          targetRoute={route}
          onBack={() => navigate("home")}
          onLogin={handleLogin}
          loading={authLoading}
          error={authError}
        />
      );
    }
    if (!canAccessRoute(route, user.role)) {
      return <AccessDenied onBack={() => navigate("home")} />;
    }
    return <AdminPanel onBack={() => navigate("home")} />;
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
            onClick={() => navigate("tablet")}
            className="bg-white rounded-2xl p-8 shadow-lg hover:shadow-2xl transition group border-t-4 transform hover:scale-105 border-[#CC9333] text-left"
          >
            <div className="w-14 h-14 bg-[#1D326D]/10 rounded-xl flex items-center justify-center mb-4">
              <Tablet className="text-[#1D326D]" />
            </div>
            <h2 className="text-[#1D326D] font-bold text-xl mb-2">
              Visitor Check-In
            </h2>
            <p className="text-[#969698]">
              Self-service kiosk for visitor registration
            </p>
          </button>

          {/* Front Desk */}
          <button
            onClick={() => navigate("frontdesk")}
            className="bg-white rounded-2xl p-8 shadow-lg hover:shadow-2xl transition group border-t-4 transform hover:scale-105 border-[#CC9333] text-left"
          >
            <div className="w-14 h-14 bg-[#1D326D]/10 rounded-xl flex items-center justify-center mb-4">
              <Monitor className="text-[#1D326D]" />
            </div>
            <h2 className="text-[#1D326D] text-xl font-bold mb-2">
              Front Desk
            </h2>
            <p className="text-[#969698]">
              Approve and manage incoming visitors
            </p>
          </button>

          {/* Admin */}
          <button
            onClick={() => navigate("admin")}
            className="bg-white rounded-2xl p-8 shadow-lg hover:shadow-2xl transition group border-t-4 transform hover:scale-105 border-[#CC9333] text-left"
          >
            <div className="w-14 h-14 bg-[#1D326D]/10 rounded-xl flex items-center justify-center mb-4">
              <Settings className="text-[#1D326D]" />
            </div>
            <h2 className="text-[#1D326D] text-xl font-bold mb-2">
              Admin Panel
            </h2>
            <p className="text-[#969698]">Configure system and Audit log</p>
          </button>
        </div>
      </div>
    </div>
  );
}
