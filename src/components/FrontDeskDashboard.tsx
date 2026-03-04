import { useState, useEffect, useRef } from "react";
import {
  Clock,
  CheckCircle,
  XCircle,
  X,
  Users,
  AlertCircle,
  Loader2,
  RefreshCw,
  Eye,
  Facebook,
  Instagram,
  Linkedin,
  Twitter,
} from "lucide-react";
import { toast, Toaster } from "sonner";
import { supabase } from "../supabase-client";
import { projectId, publicAnonKey } from "../utils/supabase/info";
import logo from "../assets/fmdq-logo 2.png";
import {
  checkoutVisitFromApi,
  fetchFrontDeskDashboardFromApi,
} from "../utils/server-api";

interface Visit {
  id: string;
  visitor_name: string | null;
  description: string | null;
  visit_type: string | null;
  host_staff: string | null;
  status: string | null;
  check_in_time: string | null;
  check_out_time: string | null;
  duration_minutes: number | null;
  decision_reason: string | null;
}

interface DashboardStats {
  pending_approval: number;
  in_progress: number;
  checked_in: number;
  completed: number;
  rejected: number;
  total_today: number;
}

export function FrontDeskDashboard({
  onBack: _onBack,
}: {
  onBack: () => void;
}) {
  const MAX_REASON_LENGTH = 250;
  const POLL_INTERVAL_MS = 30000;
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [listLoading, setListLoading] = useState(false);
  const [selectedVisit, setSelectedVisit] = useState<Visit | null>(null);
  const [selectedStatus, setSelectedStatus] = useState<
    | "pending"
    | "in_progress"
    | "approved"
    | "rejected"
    | "completed"
    | "total_today"
  >("pending");
  const selectedStatusRef = useRef<
    "pending" | "in_progress" | "approved" | "rejected" | "completed" | "total_today"
  >("pending");
  const [pendingVisits, setPendingVisits] = useState<Visit[]>([]);
  const [allVisits, setAllVisits] = useState<Visit[]>([]);
  const pendingIdsRef = useRef<Set<string>>(new Set());
  const hasLoadedRef = useRef(false);
  const [confirmAction, setConfirmAction] = useState<{
    id: string;
    type: "approve" | "reject" | "checkout";
    name: string;
    hostStaff?: string | null;
  } | null>(null);
  const [actionReason, setActionReason] = useState("");
  const [hostEmailInput, setHostEmailInput] = useState("");
  const [resultModal, setResultModal] = useState<{
    title: string;
    message: string;
  } | null>(null);
  const [isRefreshAnimating, setIsRefreshAnimating] = useState(false);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(null);
  const apiBaseUrl = `https://${projectId}.supabase.co/functions/v1/server`;

  useEffect(() => {
    selectedStatusRef.current = selectedStatus;
    if (selectedStatus !== "pending") {
      void loadAllVisits(selectedStatus);
    } else {
      setListLoading(false);
    }
  }, [selectedStatus]);

  useEffect(() => {
    if (!confirmAction || confirmAction.type === "checkout") {
      setHostEmailInput("");
      return;
    }

    setHostEmailInput("");
  }, [confirmAction]);

  const getTodayRange = () => {
    const today = new Date().toISOString().split("T")[0];
    return {
      start: new Date(`${today}T00:00:00`).toISOString(),
      end: new Date(`${today}T23:59:59.999`).toISOString(),
    };
  };

  const playNotificationSound = () => {
    try {
      const context = new AudioContext();
      const oscillator = context.createOscillator();
      const gain = context.createGain();

      oscillator.type = "sine";
      oscillator.frequency.value = 880;
      gain.gain.value = 0.12;

      oscillator.connect(gain);
      gain.connect(context.destination);

      oscillator.start();
      oscillator.stop(context.currentTime + 0.2);
    } catch (error) {
      // Ignore audio errors (autoplay restrictions, etc.)
    }
  };

  async function loadDashboard() {
    const { start, end } = getTodayRange();
    try {
      const payload = await fetchFrontDeskDashboardFromApi({ start, end });
      const pending = (payload.pendingVisits || []) as Visit[];

      const pendingIds = new Set(pending.map((visit) => visit.id));
      if (hasLoadedRef.current) {
        const previousIds = pendingIdsRef.current;
        const newCount = pending.filter(
          (visit) => !previousIds.has(visit.id),
        ).length;
        if (newCount > 0) {
          toast.info(
            `${newCount} new pending approval${newCount > 1 ? "s" : ""}`,
          );
          playNotificationSound();
        }
      }

      pendingIdsRef.current = pendingIds;
      hasLoadedRef.current = true;
      setPendingVisits(pending);
      setStats(payload.stats || null);
      setLastUpdatedAt(new Date().toISOString());
      setLoading(false);

      const currentSelectedStatus = selectedStatusRef.current;
      if (currentSelectedStatus !== "pending") {
        await loadAllVisits(currentSelectedStatus);
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to load dashboard data";
      console.error("Failed to load dashboard:", message);
      toast.error(message);
      setPendingVisits([]);
      setStats(null);
      setLoading(false);
    }
  }

  async function loadAllVisits(status = selectedStatusRef.current) {
    setListLoading(true);
    const { start, end } = getTodayRange();
    try {
      const payload = await fetchFrontDeskDashboardFromApi({
        start,
        end,
        statusScope: status,
      });
      setAllVisits((payload.visits || []) as Visit[]);
      setListLoading(false);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to load visits";
      toast.error(message);
      setListLoading(false);
      return;
    }
  }

  useEffect(() => {
    const runRefresh = () => {
      void loadDashboard();
    };

    runRefresh();
    const interval = setInterval(() => {
      if (!document.hidden) {
        runRefresh();
      }
    }, POLL_INTERVAL_MS);

    const onVisibilityChange = () => {
      if (!document.hidden) {
        runRefresh();
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  const handleCheckOut = async (visitId: string) => {
    try {
      const payload = await checkoutVisitFromApi(visitId);
      const durationMinutes = payload?.visit?.duration_minutes ?? null;
      await loadDashboard();
      await loadAllVisits();
      await writeAuditLog("visit_checkout", {
        visitId,
        duration: durationMinutes,
        source: "frontdesk_dashboard",
      });
      toast.success("Visitor checked out successfully");
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to check out visitor";
      toast.error(message);
      return;
    }
  };

  const hasProvidedVisitorName = (value: string | null | undefined) => {
    const normalized = String(value ?? "")
      .trim()
      .toLowerCase();
    return (
      normalized.length > 0 &&
      !["n/a", "na", "unknown", "unknown visitor"].includes(normalized)
    );
  };

  const getHostDisplayForVisit = (visit: Visit) => {
    if (!hasProvidedVisitorName(visit.visitor_name)) {
      return "";
    }
    return visit.host_staff || "N/A";
  };

  const writeAuditLog = async (
    action: string,
    details: Record<string, unknown>,
  ) => {
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData.session?.access_token;
      const roleSessionRaw =
        typeof window !== "undefined"
          ? window.localStorage.getItem("vms_role_session")
          : null;
      const roleSession = roleSessionRaw ? JSON.parse(roleSessionRaw) : null;

      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        apikey: publicAnonKey,
      };

      if (accessToken) {
        headers.Authorization = `Bearer ${accessToken}`;
      } else if (roleSession?.email && roleSession?.role) {
        headers["x-role-email"] = roleSession.email;
        headers["x-role"] = roleSession.role;
      }

      await fetch(`${apiBaseUrl}/audit/log`, {
        method: "POST",
        headers,
        body: JSON.stringify({ action, details }),
      });
    } catch {
      // Audit telemetry should never block main user actions.
    }
  };

  const handleApprove = async (visitId: string) => {
    const trimmedReason = actionReason.trim();
    const approvalReason = trimmedReason || "Approved by front desk";

    const { data: sessionData } = await supabase.auth.getSession();
    const accessToken = sessionData.session?.access_token;
    const roleSessionRaw =
      typeof window !== "undefined"
        ? window.localStorage.getItem("vms_role_session")
        : null;
    const roleSession = roleSessionRaw ? JSON.parse(roleSessionRaw) : null;
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      apikey: publicAnonKey,
    };
    if (accessToken) {
      headers.Authorization = `Bearer ${accessToken}`;
    } else if (roleSession?.email && roleSession?.role) {
      headers["x-role-email"] = roleSession.email;
      headers["x-role"] = roleSession.role;
    }

    const response = await fetch(`${apiBaseUrl}/visits/${visitId}/approve`, {
      method: "PUT",
      headers,
      body: JSON.stringify({ reason: approvalReason }),
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      toast.error(payload?.error || "Failed to approve visit");
      return;
    }

    setResultModal({
      title: "Visit Approved",
      message: `You approved ${confirmAction?.name || "this visitor"}.`,
    });
    setActionReason("");
    toast.success("Visit approved");
    void loadDashboard();
    void loadAllVisits();
    void sendDecisionNotification(
      visitId,
      "Approved",
      approvalReason,
      hostEmailInput.trim(),
    );
  };

  const handleReject = async (visitId: string) => {
    const trimmedReason = actionReason.trim();
    if (!trimmedReason) {
      toast.error("Provide a reason before rejecting.");
      return;
    }
    if (trimmedReason.length > MAX_REASON_LENGTH) {
      toast.error(`Reason cannot exceed ${MAX_REASON_LENGTH} characters.`);
      return;
    }

    const { data: sessionData } = await supabase.auth.getSession();
    const accessToken = sessionData.session?.access_token;
    const roleSessionRaw =
      typeof window !== "undefined"
        ? window.localStorage.getItem("vms_role_session")
        : null;
    const roleSession = roleSessionRaw ? JSON.parse(roleSessionRaw) : null;
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      apikey: publicAnonKey,
    };
    if (accessToken) {
      headers.Authorization = `Bearer ${accessToken}`;
    } else if (roleSession?.email && roleSession?.role) {
      headers["x-role-email"] = roleSession.email;
      headers["x-role"] = roleSession.role;
    }

    const response = await fetch(`${apiBaseUrl}/visits/${visitId}/reject`, {
      method: "PUT",
      headers,
      body: JSON.stringify({ reason: trimmedReason }),
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      toast.error(payload?.error || "Failed to reject visit");
      return;
    }

    setResultModal({
      title: "Visit Rejected",
      message: `You rejected ${confirmAction?.name || "this visitor"} with reason: ${trimmedReason}`,
    });
    setActionReason("");
    toast.success("Visit rejected");
    void loadDashboard();
    void loadAllVisits();
    void sendDecisionNotification(
      visitId,
      "Rejected",
      trimmedReason,
      hostEmailInput.trim(),
    );
  };

  const sendDecisionNotification = async (
    visitId: string,
    decision: "Approved" | "Rejected",
    reason: string,
    hostEmail?: string,
  ) => {
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData.session?.access_token;
      const roleSessionRaw =
        typeof window !== "undefined"
          ? window.localStorage.getItem("vms_role_session")
          : null;
      const roleSession = roleSessionRaw ? JSON.parse(roleSessionRaw) : null;

      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        apikey: publicAnonKey,
      };

      if (accessToken) {
        headers.Authorization = `Bearer ${accessToken}`;
      } else if (roleSession?.email && roleSession?.role) {
        headers["x-role-email"] = roleSession.email;
        headers["x-role"] = roleSession.role;
      }

      await fetch(`${apiBaseUrl}/notifications/visit-decision`, {
        method: "POST",
        headers,
        body: JSON.stringify({ visitId, decision, reason, hostEmail }),
      });
    } catch {
      // Ignore notification failures to keep primary workflow responsive.
    }
  };

  const formatTime = (timestamp?: string) => {
    if (!timestamp) return "N/A";
    return new Date(timestamp).toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
    });
  };

  const formatDate = (timestamp?: string) => {
    if (!timestamp) return "N/A";
    const date = new Date(timestamp);
    return `${date.toLocaleDateString("en-US", {
      month: "long",
      day: "numeric",
      year: "numeric",
    })} ${date.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
    })}`;
  };

  const formatShortDateTime = (timestamp?: string) => {
    if (!timestamp) return "N/A";
    const date = new Date(timestamp);
    return `${date.toLocaleDateString("en-US", {
      month: "long",
      day: "numeric",
      year: "numeric",
    })} ${date.toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit",
    })}`;
  };

  const formatLastUpdated = (timestamp: string | null) => {
    if (!timestamp) return "Waiting for first update...";
    return new Date(timestamp).toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      second: "2-digit",
    });
  };

  const getStatusBadge = (status: string) => {
    const badges: Record<string, { color: string; text: string; icon: any }> = {
      "pending approval": {
        color: "bg-yellow-100 text-yellow-800",
        text: "Pending",
        icon: Clock,
      },
      approved: {
        color: "bg-blue-100 text-blue-800",
        text: "Approved",
        icon: CheckCircle,
      },
      rejected: {
        color: "bg-red-100 text-red-800",
        text: "Rejected",
        icon: XCircle,
      },
      "checked-in": {
        color: "bg-green-100 text-green-800",
        text: "Checked In",
        icon: CheckCircle,
      },
      completed: {
        color: "bg-gray-100 text-gray-800",
        text: "Completed",
        icon: CheckCircle,
      },
    };

    const key = status?.toLowerCase?.() ?? status;
    const badge = badges[key] || {
      color: "bg-gray-100 text-gray-800",
      text: status,
      icon: AlertCircle,
    };
    const Icon = badge.icon;

    return (
      <span
        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full ${badge.color}`}
      >
        <Icon className="w-4 h-4" />
        {badge.text}
      </span>
    );
  };

  const statusHeader = (() => {
    const map: Record<typeof selectedStatus, { label: string; icon: any }> = {
      pending: { label: "Pending Requests", icon: Clock },
      in_progress: { label: "In Progress Visits", icon: Users },
      approved: { label: "Checked-In Visits", icon: CheckCircle },
      rejected: { label: "Rejected Visits", icon: XCircle },
      completed: { label: "Completed Visits", icon: CheckCircle },
      total_today: { label: "All Visits Today", icon: Users },
    };

    return map[selectedStatus];
  })();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#ECEFF3] flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-[#1D326D]" />
      </div>
    );
  }

  const StatusIcon = statusHeader.icon;
  const handleRefreshClick = async () => {
    setIsRefreshAnimating(true);
    await loadDashboard();
    window.setTimeout(() => {
      setIsRefreshAnimating(false);
    }, 2200);
  };

  return (
    <div className="min-h-screen bg-[#ECEFF3]">
      <Toaster position="top-right" richColors />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <div className="bg-[#F6F8FB] border border-[#D9DEE8] rounded-2xl shadow-sm overflow-hidden mb-8">
          <div className="px-4 sm:px-6 py-4 flex items-center justify-between">
            <img src={logo} alt="FMDQ" className="h-10 w-auto" />
            <button
              onClick={handleRefreshClick}
              className="h-11 px-4 inline-flex items-center gap-2 rounded-lg border border-[#D9E0EC] bg-white text-[#1F2D4E] hover:border-[#BFCBE0] hover:bg-[#F8FAFD] active:scale-[0.99] focus:outline-none focus:ring-2 focus:ring-[#1D326D]/20 focus:border-[#1D326D]/35 transition-all duration-200 shadow-sm"
            >
              <RefreshCw
                className={`w-4 h-4 ${isRefreshAnimating ? "animate-spin" : ""}`}
              />
              Refresh
            </button>
          </div>
          <div className="px-4 sm:px-6 py-3 bg-white border-t border-[#E3E7EF]">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
              <div>
                <h1 className="text-[#1D326D] text-2xl font-semibold">
                  Front Desk Dashboard
                </h1>
                <p className="text-[#6A7388] mt-1">
                  Monitor and manage visitor check-ins
                </p>
                <p className="text-[#6A7388] text-sm mt-1">
                  Last updated: {formatLastUpdated(lastUpdatedAt)}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-4 mb-8">
          <button
            type="button"
            onClick={() => setSelectedStatus("pending")}
            className={`text-left bg-white rounded-xl shadow-sm p-4 sm:p-6 border transition-transform duration-200 hover:scale-[1.01] ${
              selectedStatus === "pending"
                ? "border-[#2B8FEA] ring-2 ring-[#2B8FEA]/20"
                : "border-[#E2E6EF]"
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <p className="text-gray-600">Pending</p>
              <Clock className="w-6 h-6 text-[#CC9333]" />
            </div>
            <p className="text-gray-900 text-2xl">
              {stats?.pending_approval || 0}
            </p>
          </button>

          <button
            type="button"
            onClick={() => setSelectedStatus("in_progress")}
            className={`text-left bg-white rounded-lg shadow p-4 sm:p-6 border-2 transition-transform duration-200 hover:scale-[1.02] ${
              selectedStatus === "in_progress"
                ? "border-[#CC9333] ring-2 ring-[#CC9333]/30"
                : "border-transparent"
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <p className="text-gray-600">In Progress</p>
              <Users className="w-6 h-6 text-[#21A5D3]" />
            </div>
            <p className="text-gray-900 text-2xl">{stats?.in_progress || 0}</p>
          </button>

          <button
            type="button"
            onClick={() => setSelectedStatus("approved")}
            className={`text-left bg-white rounded-lg shadow p-4 sm:p-6 border-2 transition-transform duration-200 hover:scale-[1.02] ${
              selectedStatus === "approved"
                ? "border-[#CC9333] ring-2 ring-[#CC9333]/30"
                : "border-transparent"
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <p className="text-gray-600">Checked In</p>
              <CheckCircle className="w-6 h-6 text-[#2C761A]" />
            </div>
            <p className="text-gray-900 text-2xl">{stats?.checked_in || 0}</p>
          </button>

          <button
            type="button"
            onClick={() => setSelectedStatus("completed")}
            className={`text-left bg-white rounded-lg shadow p-4 sm:p-6 border-2 transition-transform duration-200 hover:scale-[1.02] ${
              selectedStatus === "completed"
                ? "border-[#CC9333] ring-2 ring-[#CC9333]/30"
                : "border-transparent"
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <p className="text-gray-600">Completed</p>
              <CheckCircle className="w-6 h-6 text-[#848487]" />
            </div>
            <p className="text-gray-900 text-2xl">{stats?.completed || 0}</p>
          </button>

          <button
            type="button"
            onClick={() => setSelectedStatus("rejected")}
            className={`text-left bg-white rounded-lg shadow p-4 sm:p-6 border-2 transition-transform duration-200 hover:scale-[1.02] ${
              selectedStatus === "rejected"
                ? "border-[#CC9333] ring-2 ring-[#CC9333]/30"
                : "border-transparent"
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <p className="text-gray-600">Rejected</p>
              <XCircle className="w-6 h-6 text-[#8C2618]" />
            </div>
            <p className="text-gray-900 text-2xl">{stats?.rejected || 0}</p>
          </button>

          <button
            type="button"
            onClick={() => setSelectedStatus("total_today")}
            className={`text-left bg-white rounded-lg shadow p-4 sm:p-6 border-2 transition-transform duration-200 hover:scale-[1.02] ${
              selectedStatus === "total_today"
                ? "border-[#CC9333] ring-2 ring-[#CC9333]/30"
                : "border-transparent"
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <p className="text-gray-600">Total Today</p>
              <Users className="w-6 h-6 text-[#1D326D]" />
            </div>
            <p className="text-gray-900 text-2xl">{stats?.total_today || 0}</p>
          </button>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-[#DDE3EE] overflow-hidden">
          <div className="px-4 sm:px-6 pt-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-[#1D326D]/10 flex items-center justify-center">
                <StatusIcon className="w-5 h-5 text-[#1D326D]" />
              </div>
              <div>
                <h2 className="text-[#1D326D] text-xl font-semibold">
                  {statusHeader.label}
                </h2>
                <p className="text-gray-500">
                  Showing {statusHeader.label.toLowerCase()}
                </p>
              </div>
            </div>
          </div>

          {/* Pending Visits */}
          {selectedStatus === "pending" && (
            <div className="p-4 sm:p-6">
              {pendingVisits.length === 0 ? (
                <div className="text-center py-12 text-gray-500">
                  <Clock className="w-12 h-12 mx-auto mb-3 opacity-50" />
                  <p>No pending approvals</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {pendingVisits.map((visit) => (
                    <div
                      key={visit.id}
                      className="border border-gray-200 rounded-xl p-4 hover:border-[#CC9333] transition-colors"
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <div className="flex items-center gap-3 mb-2">
                            <h3 className="text-gray-900">
                              {visit.visitor_name || "Unknown"}
                            </h3>
                            {getStatusBadge(visit.status || "")}
                          </div>

                          <div className="grid grid-cols-2 gap-4 text-gray-600">
                            <div>
                              <p className="text-sm uppercase tracking-wide text-gray-400">
                                Visitor
                              </p>
                              <p className="text-lg font-semibold text-[#1D326D]">
                                {visit.visitor_name || "N/A"}
                              </p>
                              <p>Visit Type: {visit.visit_type || "N/A"}</p>
                            </div>
                            <div>
                              <p className="text-sm uppercase tracking-wide text-gray-400">
                                Host
                              </p>
                              <p className="text-lg font-semibold text-[#1D326D]">
                                {getHostDisplayForVisit(visit)}
                              </p>
                              <p>
                                Requested:{" "}
                                {formatTime(visit.check_in_time || undefined)}
                              </p>
                              <p className="mt-2">
                                Purpose: {visit.description || "N/A"}
                              </p>
                            </div>
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <button
                            onClick={() =>
                              setConfirmAction({
                                id: visit.id,
                                type: "approve",
                                name: visit.visitor_name || "this visitor",
                                hostStaff: hasProvidedVisitorName(
                                  visit.visitor_name,
                                )
                                  ? visit.host_staff
                                  : null,
                              })
                            }
                            className="min-w-28 h-11 px-4 bg-[#1D326D] text-white text-base rounded-full hover:bg-[#14285b] transition-colors shadow-sm"
                          >
                            Approve
                          </button>
                          <button
                            onClick={() =>
                              setConfirmAction({
                                id: visit.id,
                                type: "reject",
                                name: visit.visitor_name || "this visitor",
                                hostStaff: hasProvidedVisitorName(
                                  visit.visitor_name,
                                )
                                  ? visit.host_staff
                                  : null,
                              })
                            }
                            className="min-w-28 h-11 px-4 bg-[#C32921] text-white text-base rounded-full hover:bg-[#A51F19] transition-colors shadow-sm"
                          >
                            Reject
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Filtered Visits */}
          {selectedStatus !== "pending" && (
            <div className="p-4 sm:p-6">
              {listLoading ? (
                <div className="flex items-center justify-center py-16 text-gray-500">
                  <Loader2 className="w-6 h-6 animate-spin text-[#1D326D]" />
                  <span className="ml-3">
                    Loading {statusHeader.label.toLowerCase()}...
                  </span>
                </div>
              ) : allVisits.length === 0 ? (
                <div className="text-center py-12 text-gray-500">
                  <Users className="w-12 h-12 mx-auto mb-3 opacity-50" />
                  <p>No visits found</p>
                </div>
              ) : (
                <div className="border border-[#E3E7EF] rounded-2xl bg-[#F8FAFD] p-3 overflow-hidden">
                  <table className="w-full table-fixed text-sm">
                    <thead>
                      <tr>
                        <th className="w-[12%] px-2 py-2.5 text-left text-white bg-[#1E3775] text-[11px] font-semibold uppercase tracking-wide rounded-l-xl">
                          Visitor
                        </th>
                        <th className="w-[12%] px-2 py-2.5 text-left text-white bg-[#1E3775] text-[11px] font-semibold uppercase tracking-wide">
                          Visit Type
                        </th>
                        <th className="w-[12%] px-2 py-2.5 text-left text-white bg-[#1E3775] text-[11px] font-semibold uppercase tracking-wide">
                          Host
                        </th>
                        <th className="w-[19%] px-2 py-2.5 text-left text-white bg-[#1E3775] text-[11px] font-semibold uppercase tracking-wide">
                          Description
                        </th>
                        <th className="w-[11%] px-2 py-2.5 text-center text-white bg-[#1E3775] text-[11px] font-semibold uppercase tracking-wide">
                          Status
                        </th>
                        <th className="w-[12%] px-2 py-2.5 text-left text-white bg-[#1E3775] text-[11px] font-semibold uppercase tracking-wide whitespace-nowrap">
                          Check In
                        </th>
                        <th className="w-[10%] px-2 py-2.5 text-left text-white bg-[#1E3775] text-[11px] font-semibold uppercase tracking-wide whitespace-nowrap">
                          Check Out
                        </th>
                        <th className="w-[12%] px-2 py-2.5 text-left text-white bg-[#1E3775] text-[11px] font-semibold uppercase tracking-wide rounded-r-xl">
                          Details
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {allVisits.map((visit) => {
                        const normalizedStatus = (
                          visit.status || ""
                        ).toLowerCase();
                        const statusClasses =
                          normalizedStatus === "approved"
                            ? "bg-[#E8F5EA] text-[#206C3A]"
                            : normalizedStatus === "completed"
                              ? "bg-[#E8F0FF] text-[#1D326D]"
                              : normalizedStatus === "rejected"
                                ? "bg-[#FDECEC] text-[#B42318]"
                                : normalizedStatus === "pending approval"
                                  ? "bg-[#FFF7E8] text-[#A05A00]"
                                  : "bg-[#EEF1F6] text-[#4A5568]";

                        return (
                          <tr
                            key={visit.id}
                            className="border-b border-[#E8EDF5] last:border-b-0 hover:bg-[#F5F8FF]"
                          >
                            <td className="px-2 py-3 text-[#1D326D] font-medium break-words">
                              {visit.visitor_name || "Unknown"}
                            </td>
                            <td className="px-2 py-3 text-[#52607A] break-words">
                              {visit.visit_type || "N/A"}
                            </td>
                            <td className="px-2 py-3 text-[#52607A] break-words">
                              {getHostDisplayForVisit(visit)}
                            </td>
                            <td className="px-2 py-3 text-[#52607A]">
                              <p
                                className="truncate"
                                title={visit.description || ""}
                              >
                                {visit.description || "N/A"}
                              </p>
                            </td>
                            <td className="px-2 py-3">
                              <div className="w-full flex justify-center">
                                <span
                                  className={`inline-flex items-center justify-center rounded-full px-2.5 py-1 text-sm font-semibold whitespace-nowrap ${statusClasses}`}
                                >
                                  {visit.status || "N/A"}
                                </span>
                              </div>
                            </td>
                            <td className="px-2 py-3 text-[#52607A]">
                              {formatShortDateTime(
                                visit.check_in_time || undefined,
                              )}
                            </td>
                            <td className="px-2 py-3 text-[#52607A] whitespace-nowrap">
                              {formatTime(visit.check_out_time || undefined)}
                            </td>
                            <td className="px-2 py-3">
                              <div className="flex items-center gap-1.5">
                                <button
                                  onClick={() => setSelectedVisit(visit)}
                                  className="h-9 px-3 bg-[#E8F0FF] text-[#1D326D] text-sm rounded-full hover:bg-[#D7E6FF] transition-colors shadow-sm"
                                  title="View Details"
                                >
                                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                                    <Eye className="w-4 h-4" />
                                    View
                                  </span>
                                </button>
                                {visit.status === "Checked-In" && (
                                  <button
                                    onClick={() =>
                                      setConfirmAction({
                                        id: visit.id,
                                        type: "checkout",
                                        name:
                                          visit.visitor_name || "this visitor",
                                        hostStaff: hasProvidedVisitorName(
                                          visit.visitor_name,
                                        )
                                          ? visit.host_staff
                                          : null,
                                      })
                                    }
                                    className="h-9 px-3 bg-[#1D326D] text-white text-sm rounded-full hover:bg-[#14285b] transition-colors shadow-sm whitespace-nowrap"
                                  >
                                    Check Out
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
      <footer>
        <div className="bg-white border-t border-[#D7DCE6] px-4 sm:px-10 py-4 sm:py-5">
          <div className="max-w-7xl mx-auto flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <a
                  href="https://www.linkedin.com/company/fmdq-otc-securities-exchange"
                  target="_blank"
                  rel="noreferrer"
                  aria-label="FMDQ on LinkedIn"
                  className="w-7 h-7 rounded-sm bg-[#EEF1F6] text-[#1D326D] border border-[#D6DCE8] flex items-center justify-center"
                >
                  <Linkedin className="w-4 h-4" />
                </a>
                <a
                  href="https://x.com/fmdqgroup"
                  target="_blank"
                  rel="noreferrer"
                  aria-label="FMDQ on X"
                  className="w-7 h-7 rounded-sm bg-[#EEF1F6] text-[#1D326D] border border-[#D6DCE8] flex items-center justify-center"
                >
                  <Twitter className="w-4 h-4" />
                </a>
                <a
                  href="https://instagram.com/fmdqgroup"
                  target="_blank"
                  rel="noreferrer"
                  aria-label="FMDQ on Instagram"
                  className="w-7 h-7 rounded-sm bg-[#EEF1F6] text-[#1D326D] border border-[#D6DCE8] flex items-center justify-center"
                >
                  <Instagram className="w-4 h-4" />
                </a>
                <a
                  href="https://facebook.com/fmdqgroup"
                  target="_blank"
                  rel="noreferrer"
                  aria-label="FMDQ on Facebook"
                  className="w-7 h-7 rounded-sm bg-[#EEF1F6] text-[#1D326D] border border-[#D6DCE8] flex items-center justify-center"
                >
                  <Facebook className="w-4 h-4" />
                </a>
              </div>
            </div>
            <div className="text-left md:text-right">
              <p className="text-xl font-semibold">
                <span className="text-[#1D326D]">Powered by </span>
                <span className="text-[#C08A2E]">iQx Consult Limited.</span>
              </p>
              <p className="mt-1 text-[#243E7B] text-base">
                Copyright {"\u00A9"} FMDQ Group PLC. All rights reserved.
              </p>
            </div>
          </div>
        </div>
      </footer>

      {/* Visit Details Modal */}
      {selectedVisit && (
        <div className="fixed inset-0 bg-white/85 backdrop-blur-[1px] flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg max-w-lg w-full max-h-[86vh] overflow-y-auto shadow-2xl border border-gray-200">
            <div className="p-4 sm:p-6 border-b border-gray-200">
              <h2 className="text-gray-900">Visit Details</h2>
            </div>

            <div className="p-4 sm:p-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-gray-600 mb-1">Visitor Name</p>
                  <p className="text-gray-900">
                    {selectedVisit.visitor_name || "N/A"}
                  </p>
                </div>
                <div>
                  <p className="text-gray-600 mb-1">Visit Type</p>
                  <p className="text-gray-900">
                    {selectedVisit.visit_type || "N/A"}
                  </p>
                </div>
                <div>
                  <p className="text-gray-600 mb-1">Description</p>
                  <p className="text-gray-900">
                    {selectedVisit.description || "N/A"}
                  </p>
                </div>
                <div>
                  <p className="text-gray-600 mb-1">Host</p>
                  <p className="text-gray-900">
                    {getHostDisplayForVisit(selectedVisit)}
                  </p>
                </div>
                <div>
                  <p className="text-gray-600 mb-1">Status</p>
                  <div className="mt-1">
                    {getStatusBadge(selectedVisit.status || "")}
                  </div>
                </div>
                <div>
                  <p className="text-gray-600 mb-1">Decision Reason</p>
                  <p className="text-gray-900">
                    {selectedVisit.decision_reason || "N/A"}
                  </p>
                </div>
                <div>
                  <p className="text-gray-600 mb-1">Check In Time</p>
                  <p className="text-gray-900">
                    {formatDate(selectedVisit.check_in_time || undefined)}
                  </p>
                </div>
                <div>
                  <p className="text-gray-600 mb-1">Check Out Time</p>
                  <p className="text-gray-900">
                    {formatDate(selectedVisit.check_out_time || undefined)}
                  </p>
                </div>
                <div>
                  <p className="text-gray-600 mb-1">Duration</p>
                  <p className="text-gray-900">
                    {selectedVisit.duration_minutes !== null &&
                    selectedVisit.duration_minutes !== undefined
                      ? `${selectedVisit.duration_minutes} minutes`
                      : "N/A"}
                  </p>
                </div>
              </div>
            </div>

            <div className="p-4 sm:p-6 border-t border-gray-200">
              <button
                onClick={() => setSelectedVisit(null)}
                className="px-4 py-2 bg-gray-200 text-gray-700 rounded-full hover:bg-gray-300 transition-colors min-w-28"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmAction && (
        <div className="fixed inset-0 bg-[#1D326D]/55 backdrop-blur-[2px] flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full border-[3px] border-[#E8D9AF]">
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#EEF1F6]">
              <h3 className="text-[#1F2D4E] text-xl leading-none">
                Action Confirmation
              </h3>
              <button
                onClick={() => {
                  setConfirmAction(null);
                  setActionReason("");
                }}
                className="w-7 h-7 rounded-full border border-[#1F2D4E] text-[#1F2D4E] flex items-center justify-center hover:bg-[#F4F6FB] transition-colors"
                aria-label="Close confirmation dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="px-5 sm:px-6 py-6">
              <p className="text-center text-[#27324B] text-base sm:text-lg">
                {confirmAction.type === "checkout"
                  ? `Are you sure you want to check out ${confirmAction.name}?`
                  : `Are you sure you want to ${
                      confirmAction.type === "approve" ? "Approve" : "Reject"
                    } ${confirmAction.name}?`}
              </p>
              {confirmAction.type === "reject" ? (
                <div className="mt-4 max-w-sm mx-auto">
                  <textarea
                    value={actionReason}
                    onChange={(e) =>
                      setActionReason(e.target.value.slice(0, MAX_REASON_LENGTH))
                    }
                    placeholder="Reason for Rejection"
                    maxLength={MAX_REASON_LENGTH}
                    rows={4}
                    className="w-full px-4 py-3 bg-[#F6F6F7] border border-[#D5D8DF] rounded-xl text-[#24314C] placeholder:text-[#848A99] focus:outline-none focus:ring-2 focus:ring-[#1D326D]/25 resize-none"
                  />
                  <p className="mt-1 text-xs text-[#6A7388] text-right">
                    {actionReason.length}/{MAX_REASON_LENGTH}
                  </p>
                </div>
              ) : null}
              {confirmAction.type === "approve" ? (
                <div className="mt-3 max-w-sm mx-auto">
                  <input
                    type="email"
                    value={hostEmailInput}
                    onChange={(e) => setHostEmailInput(e.target.value)}
                    placeholder="Host email (optional)"
                    className="w-full h-11 px-4 bg-[#F6F6F7] border border-[#D5D8DF] rounded-xl text-[#24314C] placeholder:text-[#848A99] focus:outline-none focus:ring-2 focus:ring-[#1D326D]/25"
                  />
                  <p className="mt-1 text-xs text-[#6A7388] text-center">
                    Email notification will be sent to the Host, if provided.
                  </p>
                </div>
              ) : null}
              <div className="mt-6 flex items-center justify-center gap-3">
                <button
                  onClick={() => {
                    setConfirmAction(null);
                    setActionReason("");
                    setHostEmailInput("");
                  }}
                  className="min-w-28 h-11 px-4 rounded-full bg-[#C32921] text-white text-base hover:bg-[#A51F19] transition-colors shadow-sm"
                >
                  Cancel
                </button>
                <button
                  onClick={async () => {
                    const { id, type } = confirmAction;
                    setConfirmAction(null);
                    if (type === "approve") {
                      await handleApprove(id);
                    } else if (type === "reject") {
                      await handleReject(id);
                    } else {
                      await handleCheckOut(id);
                    }
                    setHostEmailInput("");
                  }}
                  className={`min-w-28 h-11 px-4 text-white text-base rounded-full transition-colors shadow-sm ${
                    confirmAction.type === "approve"
                      ? "bg-[#1D326D] hover:bg-[#14285b]"
                      : confirmAction.type === "reject"
                        ? "bg-[#1D326D] hover:bg-[#14285b]"
                        : "bg-[#1D326D] hover:bg-[#14285b]"
                  }`}
                >
                  {confirmAction.type === "approve"
                    ? "Approve"
                    : confirmAction.type === "reject"
                      ? "Reject"
                      : "Check Out"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {resultModal ? (
        <div className="fixed inset-0 bg-[#1D326D]/55 backdrop-blur-[2px] flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full border-[3px] border-[#E8D9AF]">
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#EEF1F6]">
              <h3 className="text-[#1F2D4E] text-xl leading-none">
                Action Confirmation
              </h3>
              <button
                onClick={() => setResultModal(null)}
                className="w-7 h-7 rounded-full border border-[#1F2D4E] text-[#1F2D4E] flex items-center justify-center hover:bg-[#F4F6FB] transition-colors"
                aria-label="Close result dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="px-5 sm:px-6 py-7 flex flex-col items-center">
              <div className="w-14 h-14 rounded-full border-4 border-[#1D326D] text-[#1D326D] flex items-center justify-center">
                <CheckCircle className="w-8 h-8" />
              </div>
              <p className="mt-4 text-[#1F2D4E] text-xl leading-none">
                {resultModal.title}
              </p>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
