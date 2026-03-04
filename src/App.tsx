import { type ReactElement, useEffect, useState } from "react";
import { TabletCheckIn } from "./components/TabletCheckIn";
import { FrontDeskDashboard } from "./components/FrontDeskDashboard";
import { AdminPanel } from "./components/AdminPanel";
import { Monitor, Settings, Tablet, X } from "lucide-react";
import logo from "./assets/fmdq-logo 2.png";
import bgImg from "./assets/bg-img.jpg";
import { projectId, publicAnonKey } from "./utils/supabase/info";

type Route = "home" | "tablet" | "frontdesk" | "admin";
type Role = "admin" | "frontdesk" | "visitor";

interface RoleSession {
  email: string;
  role: Role;
}

const normalizeRole = (value: string | null | undefined): Role | null => {
  const raw = String(value ?? "")
    .trim()
    .toLowerCase();
  if (raw === "admin") return "admin";
  if (raw === "frontdesk" || raw === "front_desk" || raw === "front desk") {
    return "frontdesk";
  }
  if (
    raw === "visitor" ||
    raw === "visitor_checkin" ||
    raw === "visitor_check-in" ||
    raw === "visitor check-in" ||
    raw === "checkin" ||
    raw === "check-in"
  ) {
    return "visitor";
  }
  return null;
};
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

const LoginScreen = ({
  onLogin,
  loading,
  error,
}: {
  onLogin: (email: string, password: string) => void;
  loading: boolean;
  error: string;
}) => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#1D326D] to-[#0f1f4d] flex items-center justify-center p-6 sm:p-8">
      <div className="max-w-md w-full bg-white rounded-2xl shadow-lg p-8">
        <div className="flex justify-center mb-6 mt-12">
          <div className="bg-white rounded-xl px-6 py-3 shadow">
            <img src={logo} alt="FMDQ Logo" className="h-10 w-auto" />
          </div>
        </div>
        <h1 className="text-[#1D326D] text-2xl font-semibold">Role Sign In</h1>
        <p className="text-gray-600 mt-2">
          Enter your role email and password to continue.
        </p>

        <div className="mt-6 space-y-4">
          <div>
            <label className="block text-gray-700 mb-2">Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D326D]"
              placeholder="admin@company.com"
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
        </div>
      </div>
    </div>
  );
};

const AccessDenied = ({
  onBack,
  message,
}: {
  onBack: () => void;
  message: string;
}) => {
  return (
    <div className="min-h-screen bg-gradient-to-br from-[#1D326D] to-[#0f1f4d] flex items-center justify-center p-8">
      <div className="max-w-lg w-full bg-white rounded-2xl shadow-lg p-8 text-center">
        <h1 className="text-[#1D326D] text-2xl font-semibold">
          Access Restricted
        </h1>
        <p className="text-gray-600 mt-3">{message}</p>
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

const MissingConfigScreen = () => {
  return (
    <div className="min-h-screen bg-gradient-to-br from-[#1D326D] to-[#0f1f4d] flex items-center justify-center p-8">
      <div className="max-w-lg w-full bg-white rounded-2xl shadow-lg p-8 text-center">
        <h1 className="text-[#1D326D] text-2xl font-semibold">
          Configuration Required
        </h1>
        <p className="text-gray-600 mt-3">
          Missing Supabase setup. Add{" "}
          <code>VITE_SUPABASE_PROJECT_ID</code> and{" "}
          <code>VITE_SUPABASE_ANON_KEY</code> to <code>my-project/.env</code>.
        </p>
      </div>
    </div>
  );
};

export default function App() {
  const [route, setRoute] = useState<Route>(() => parseHashRoute());
  const [roleSession, setRoleSession] = useState<RoleSession | null>(() => {
    const stored = localStorage.getItem("vms_role_session");
    if (!stored) return null;
    try {
      const parsed = JSON.parse(stored) as RoleSession;
      const normalized = normalizeRole(parsed?.role);
      if (!normalized) return null;
      return { email: parsed.email, role: normalized };
    } catch {
      return null;
    }
  });
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState("");
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const hasSupabaseConfig = Boolean(projectId && publicAnonKey);
  const apiBaseUrl = `https://${projectId}.supabase.co/functions/v1/server`;

  useEffect(() => {
    const handleHashChange = () => {
      setRoute(parseHashRoute());
    };

    window.addEventListener("hashchange", handleHashChange);
    return () => window.removeEventListener("hashchange", handleHashChange);
  }, []);

  useEffect(() => {
    document.body.style.pointerEvents = "auto";
    document.body.style.overflow = "";
  }, [route, roleSession]);

  useEffect(() => {
    if (!roleSession) {
      setShowLogoutConfirm(false);
    }
  }, [roleSession]);

  const navigate = (next: Route) => {
    window.location.hash = next === "home" ? "" : `/${next}`;
  };

  const clearRoleSession = () => {
    localStorage.removeItem("vms_role_session");
    setRoleSession(null);
    setRoute("home");
  };

  const handleRoleLogin = async (email: string, password: string) => {
    setAuthLoading(true);
    setAuthError("");
    try {
      const response = await fetch(`${apiBaseUrl}/auth/role-login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: publicAnonKey,
        },
        body: JSON.stringify({ email, password }),
      });

      const text = await response.text();
      let payload: { session?: RoleSession; error?: string } | null = null;
      try {
        payload = text ? JSON.parse(text) : null;
      } catch {
        payload = null;
      }

      if (!response.ok) {
        throw new Error(payload?.error || text || "Failed to sign in");
      }

      const session = payload?.session as RoleSession | undefined;
      const normalizedRole = normalizeRole(session?.role);
      if (!session || !normalizedRole) {
        throw new Error("Invalid login response");
      }

      const nextSession: RoleSession = {
        email: session.email,
        role: normalizedRole,
      };
      localStorage.setItem("vms_role_session", JSON.stringify(nextSession));
      setRoleSession(nextSession);
      setShowLogoutConfirm(false);
      setRoute("home");
      navigate("home");
    } catch (error) {
      setAuthError(
        error instanceof Error ? error.message : "Failed to sign in",
      );
    } finally {
      setAuthLoading(false);
    }
  };

  if (!hasSupabaseConfig) {
    return <MissingConfigScreen />;
  }

  // ---------- VIEW SWITCH ----------
  let content: ReactElement;
  if (!roleSession) {
    content = (
      <LoginScreen
        onLogin={handleRoleLogin}
        loading={authLoading}
        error={authError}
      />
    );
  } else {
    const roleLabel =
      roleSession.role === "admin"
        ? "Admin"
        : roleSession.role === "frontdesk"
          ? "Front Desk"
          : "Visitor Check-In";

    if (route === "tablet") {
      content =
        roleSession.role === "visitor" || roleSession.role === "admin" ? (
          <TabletCheckIn onBack={() => navigate("home")} />
        ) : (
          <AccessDenied
            onBack={() => navigate("home")}
            message="Visitor Check-In access is required for this module."
          />
        );
    } else if (route === "frontdesk") {
      content =
        roleSession.role === "frontdesk" || roleSession.role === "admin" ? (
          <FrontDeskDashboard onBack={() => navigate("home")} />
        ) : (
          <AccessDenied
            onBack={() => navigate("home")}
            message="Front Desk access is required for this module."
          />
        );
    } else if (route === "admin") {
      content =
        roleSession.role === "admin" ? (
          <AdminPanel
            onBack={() => navigate("home")}
            onSignOut={() => {
              setShowLogoutConfirm(true);
            }}
          />
        ) : (
          <AccessDenied
            onBack={() => navigate("home")}
            message="Admin access is required for this module."
          />
        );
    } else {
      const isAdminAllowed = roleSession.role === "admin";
      const isVisitorAllowed = roleSession.role === "visitor" || isAdminAllowed;
      const isFrontdeskAllowed =
        roleSession.role === "frontdesk" || isAdminAllowed;

      content = (
        <div className="min-h-screen relative overflow-hidden flex items-center justify-center p-8">
          <div
            className="absolute inset-0 z-0 pointer-events-none"
            aria-hidden="true"
          >
            <div
              className="absolute inset-0 bg-center bg-cover pointer-events-none"
              style={{ backgroundImage: `url(${bgImg})`, opacity: 0.75 }}
            />
            <div className="absolute inset-0 bg-gradient-to-br from-[#1D326D]/75 to-[#0f1f4d]/75 pointer-events-none" />
          </div>
          <div className="relative z-20 max-w-5xl w-full pointer-events-auto">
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
              <p className="text-white mt-2">
                FMDQ Enterprise Visitor Workflow Platform
              </p>
              <div className="mt-4 flex justify-center">
                <div className="flex flex-col items-center gap-2 text-sm text-white/90 text-center">
                  <span>
                    Signed in as{" "}
                    <span className="font-semibold text-white">
                      {roleLabel}
                    </span>{" "}
                    ({roleSession.email})
                  </span>
                  <button
                    onClick={() => setShowLogoutConfirm(true)}
                    className="px-3 py-1.5 bg-white/10 text-white rounded-lg hover:bg-white/20 transition-colors"
                  >
                    Log out
                  </button>
                </div>
              </div>
            </div>

            {/* Modules */}
            <div
              className={`grid grid-cols-1 gap-8 ${
                isAdminAllowed ? "md:grid-cols-3" : "md:grid-cols-1"
              }`}
            >
              {/* Tablet */}
              {isVisitorAllowed && (
                <button
                  onClick={() => isVisitorAllowed && navigate("tablet")}
                  className={`bg-white rounded-2xl p-8 shadow-lg transition group border-t-4 transform text-left ${
                    isVisitorAllowed
                      ? "hover:shadow-2xl hover:scale-105 border-[#CC9333]"
                      : "opacity-50 cursor-not-allowed border-gray-200"
                  }`}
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
              )}

              {/* Front Desk */}
              {isFrontdeskAllowed && (
                <button
                  onClick={() => isFrontdeskAllowed && navigate("frontdesk")}
                  className={`bg-white rounded-2xl p-8 shadow-lg transition group border-t-4 transform text-left ${
                    isFrontdeskAllowed
                      ? "hover:shadow-2xl hover:scale-105 border-[#CC9333]"
                      : "opacity-50 cursor-not-allowed border-gray-200"
                  }`}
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
              )}

              {/* Admin */}
              {isAdminAllowed && (
                <button
                  onClick={() => isAdminAllowed && navigate("admin")}
                  className={`bg-white rounded-2xl p-8 shadow-lg transition group border-t-4 transform text-left ${
                    isAdminAllowed
                      ? "hover:shadow-2xl hover:scale-105 border-[#CC9333]"
                      : "opacity-50 cursor-not-allowed border-gray-200"
                  }`}
                >
                  <div className="w-14 h-14 bg-[#1D326D]/10 rounded-xl flex items-center justify-center mb-4">
                    <Settings className="text-[#1D326D]" />
                  </div>
                  <h2 className="text-[#1D326D] text-xl font-bold mb-2">
                    Admin Panel
                  </h2>
                  <p className="text-[#969698]">
                    Configure system and Audit log
                  </p>
                </button>
              )}
            </div>
          </div>
        </div>
      );
    }
  }

  return (
    <>
      {content}
      {showLogoutConfirm && roleSession && (
        <div className="fixed inset-0 bg-[#1D326D]/55 backdrop-blur-[2px] flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full border-[3px] border-[#E8D9AF]">
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#EEF1F6]">
              <h3 className="text-[#1F2D4E] text-xl leading-none">
                Confirm Logout
              </h3>
              <button
                onClick={() => setShowLogoutConfirm(false)}
                className="w-7 h-7 rounded-full border border-[#1F2D4E] text-[#1F2D4E] flex items-center justify-center hover:bg-[#F4F6FB] transition-colors"
                aria-label="Close logout confirmation dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="px-5 sm:px-6 py-6">
            <p className="text-center text-[#27324B] text-base sm:text-lg">
              Do you want to logout?
            </p>
            <div className="mt-6 flex items-center justify-center gap-3">
              <button
                onClick={() => setShowLogoutConfirm(false)}
                className="min-w-28 h-11 px-4 rounded-full bg-[#C32921] text-white text-base hover:bg-[#A51F19] transition-colors shadow-sm"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  setShowLogoutConfirm(false);
                  clearRoleSession();
                  navigate("home");
                }}
                className="min-w-28 h-11 px-4 bg-[#1D326D] text-white text-base rounded-full hover:bg-[#14285b] transition-colors shadow-sm"
              >
                Logout
              </button>
            </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
