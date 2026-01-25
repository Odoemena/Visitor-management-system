import { useState, useEffect } from "react";
import {
  Clock,
  CheckCircle,
  XCircle,
  Users,
  AlertCircle,
  Loader2,
  Eye,
  ArrowLeft,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "../supabase-client";

interface Visit {
  id: string;
  visitor_name: string | null;
  visit_type: string | null;
  host_staff: string | null;
  status: string | null;
  check_in_time: string | null;
  check_out_time: string | null;
  duration_minutes: number | null;
}

interface DashboardStats {
  pending_approval: number;
  checked_in: number;
  in_progress: number;
  completed: number;
  rejected: number;
  total_today: number;
}

export function FrontDeskDashboard({ onBack }: { onBack: () => void }) {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedVisit, setSelectedVisit] = useState<Visit | null>(null);
  const [selectedTab, setSelectedTab] = useState<"pending" | "all">("pending");
  const [statusFilter, setStatusFilter] = useState("all");
  const [pendingVisits, setPendingVisits] = useState<Visit[]>([]);
  const [allVisits, setAllVisits] = useState<Visit[]>([]);

  useEffect(() => {
    loadDashboard();
    const interval = setInterval(loadDashboard, 30000); // Refresh every 30 seconds
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    loadAllVisits();
  }, [selectedTab, statusFilter]);

  const getTodayRange = () => {
    const today = new Date().toISOString().split("T")[0];
    return {
      start: new Date(`${today}T00:00:00`).toISOString(),
      end: new Date(`${today}T23:59:59.999`).toISOString(),
    };
  };

  const loadDashboard = async () => {
    const { start, end } = getTodayRange();

    const { data, error: queryError } = await supabase
      .from("visits")
      .select(
        "id, visitor_name, visit_type, host_staff, status, check_in_time, check_out_time, duration_minutes",
      )
      .gte("check_in_time", start)
      .lte("check_in_time", end)
      .order("check_in_time", { ascending: false });

    if (queryError) {
      console.error("Failed to load dashboard:", queryError.message);
      toast.error(queryError.message || "Failed to load dashboard data");
      setPendingVisits([]);
      setStats(null);
      setLoading(false);
      return;
    }

    const visitsToday = data || [];
    const normalize = (value: string | null) => value?.toLowerCase() ?? "";
    const pending = visitsToday.filter(
      (visit) => normalize(visit.status) === "pending approval",
    );

    const statsData = visitsToday.reduce(
      (acc, visit) => {
        const status = normalize(visit.status);
        if (status === "pending approval") acc.pending_approval += 1;
        if (status === "checked-in") acc.checked_in += 1;
        if (status === "approved") acc.in_progress += 1;
        if (status === "completed") acc.completed += 1;
        if (status === "rejected") acc.rejected += 1;
        acc.total_today += 1;
        return acc;
      },
      {
        pending_approval: 0,
        checked_in: 0,
        in_progress: 0,
        completed: 0,
        rejected: 0,
        total_today: 0,
      } as DashboardStats,
    );

    setPendingVisits(pending);
    setStats(statsData);
    setLoading(false);
  };

  const loadAllVisits = async () => {
    if (selectedTab !== "all") return;

    const { start, end } = getTodayRange();
    let query = supabase
      .from("visits")
      .select(
        "id, visitor_name, visit_type, host_staff, status, check_in_time, check_out_time, duration_minutes",
      )
      .gte("check_in_time", start)
      .lte("check_in_time", end)
      .order("check_in_time", { ascending: false });

    if (statusFilter && statusFilter !== "all") {
      query = query.eq("status", statusFilter);
    }

    const { data, error: queryError } = await query;
    if (queryError) {
      toast.error(queryError.message || "Failed to load visits");
      return;
    }

    setAllVisits(data || []);
  };

  const handleCheckOut = async (visitId: string) => {
    const checkOutTime = new Date();
    const { data, error: fetchError } = await supabase
      .from("visits")
      .select("id, check_in_time")
      .eq("id", visitId)
      .maybeSingle();

    if (fetchError || !data) {
      toast.error(fetchError?.message || "Failed to load visit");
      return;
    }

    let durationMinutes: number | null = null;
    if (data.check_in_time) {
      const checkInMs = new Date(data.check_in_time).getTime();
      const checkOutMs = checkOutTime.getTime();
      if (!Number.isNaN(checkInMs)) {
        durationMinutes = Math.max(
          0,
          Math.round((checkOutMs - checkInMs) / 60000),
        );
      }
    }

    const { error: updateError } = await supabase
      .from("visits")
      .update({
        check_out_time: checkOutTime.toISOString(),
        status: "Completed",
        duration_minutes: durationMinutes,
      })
      .eq("id", visitId);

    if (updateError) {
      toast.error(updateError.message || "Failed to check out visitor");
      return;
    }

    await loadDashboard();
    await loadAllVisits();
    toast.success("Visitor checked out successfully");
  };

  const handleApprove = async (visitId: string) => {
    const { error: updateError } = await supabase
      .from("visits")
      .update({ status: "Approved" })
      .eq("id", visitId);

    if (updateError) {
      toast.error(updateError.message || "Failed to approve visit");
      return;
    }

    await loadDashboard();
    await loadAllVisits();
    toast.success("Visit approved");
  };

  const handleReject = async (visitId: string) => {
    const { error: updateError } = await supabase
      .from("visits")
      .update({ status: "Rejected" })
      .eq("id", visitId);

    if (updateError) {
      toast.error(updateError.message || "Failed to reject visit");
      return;
    }

    await loadDashboard();
    await loadAllVisits();
    toast.success("Visit rejected");
  };

  const formatTime = (timestamp?: string) => {
    if (!timestamp) return 'N/A';
    return new Date(timestamp).toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const formatDate = (timestamp?: string) => {
    if (!timestamp) return 'N/A';
    return new Date(timestamp).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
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
      <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full ${badge.color}`}>
        <Icon className="w-4 h-4" />
        {badge.text}
      </span>
    );
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#1D326D] to-[#0f1f4d] flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-white" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#1D326D] to-[#0f1f4d]">
      {/* Back Button */}
      <button
        onClick={onBack}
        className="fixed top-4 left-4 z-50 flex items-center gap-2 px-3 py-1.5 text-sm bg-white text-[#1D326D] rounded-lg shadow hover:bg-gray-50 transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Home
      </button>

      {/* Header */}
      <div className="bg-white shadow">
        <div className="max-w-7xl mx-auto px-6 py-6 flex items-center justify-between gap-4">
          <div>
            <h1 className="text-gray-900">Front Desk Dashboard</h1>
            <p className="text-gray-600 mt-1">
              Monitor and manage visitor check-ins
            </p>
          </div>
          <button
            onClick={loadDashboard}
            className="px-4 py-2 bg-[#1D326D] text-white rounded-lg hover:bg-[#14285b] transition-colors"
          >
            Refresh
          </button>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-6 py-8">
        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-4 mb-8">
          <div className="bg-white rounded-lg shadow p-6 border-t-4 border-[#CC9333]">
            <div className="flex items-center justify-between mb-2">
              <p className="text-gray-600">Pending</p>
              <Clock className="w-5 h-5 text-[#CC9333]" />
            </div>
            <p className="text-gray-900">{stats?.pending_approval || 0}</p>
          </div>

          <div className="bg-white rounded-lg shadow p-6 border-t-4 border-[#CC9333]">
            <div className="flex items-center justify-between mb-2">
              <p className="text-gray-600">Checked In</p>
              <CheckCircle className="w-5 h-5 text-[#1D326D]" />
            </div>
            <p className="text-gray-900">{stats?.checked_in || 0}</p>
          </div>

          <div className="bg-white rounded-lg shadow p-6 border-t-4 border-[#CC9333]">
            <div className="flex items-center justify-between mb-2">
              <p className="text-gray-600">In Progress</p>
              <Users className="w-5 h-5 text-[#1D326D]" />
            </div>
            <p className="text-gray-900">{stats?.in_progress || 0}</p>
          </div>

          <div className="bg-white rounded-lg shadow p-6 border-t-4 border-[#CC9333]">
            <div className="flex items-center justify-between mb-2">
              <p className="text-gray-600">Completed</p>
              <CheckCircle className="w-5 h-5 text-[#1D326D]" />
            </div>
            <p className="text-gray-900">{stats?.completed || 0}</p>
          </div>

          <div className="bg-white rounded-lg shadow p-6 border-t-4 border-[#CC9333]">
            <div className="flex items-center justify-between mb-2">
              <p className="text-gray-600">Rejected</p>
              <XCircle className="w-5 h-5 text-[#8B1E3F]" />
            </div>
            <p className="text-gray-900">{stats?.rejected || 0}</p>
          </div>

          <div className="bg-[#1D326D] text-white rounded-lg shadow p-6">
            <div className="flex items-center justify-between mb-2">
              <p className="opacity-90">Total Today</p>
              <Users className="w-5 h-5 opacity-90" />
            </div>
            <p>{stats?.total_today || 0}</p>
          </div>
        </div>

        {/* Tabs */}
        <div className="bg-white rounded-2xl shadow-lg border-t-4 border-[#CC9333] overflow-hidden">
          <div className="bg-[#14285b]">
            <div className="flex overflow-x-auto">
              <button
                onClick={() => setSelectedTab("pending")}
                className={`px-6 py-4 border-b-2 transition-colors whitespace-nowrap ${
                  selectedTab === "pending"
                    ? "border-[#CC9333] text-white"
                    : "border-transparent text-[#969698] hover:text-white"
                }`}
              >
                Pending Approvals ({pendingVisits.length})
              </button>
              <button
                onClick={() => setSelectedTab("all")}
                className={`px-6 py-4 border-b-2 transition-colors whitespace-nowrap ${
                  selectedTab === "all"
                    ? "border-[#CC9333] text-white"
                    : "border-transparent text-[#969698] hover:text-white"
                }`}
              >
                All Visits Today
              </button>
            </div>
          </div>

          {/* Pending Visits Tab */}
          {selectedTab === "pending" && (
            <div className="p-6">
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
                                {visit.host_staff || "N/A"}
                              </p>
                              <p>
                                Requested: {formatTime(visit.check_in_time || undefined)}
                              </p>
                            </div>
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <button
                            onClick={() => handleApprove(visit.id)}
                            className="px-4 py-2 bg-[#1D326D] text-white rounded hover:bg-[#14285b] transition-colors"
                          >
                            Approve
                          </button>
                          <button
                            onClick={() => handleReject(visit.id)}
                            className="px-4 py-2 bg-[#8B1E3F] text-white rounded hover:bg-[#6f1731] transition-colors"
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

          {/* All Visits Tab */}
          {selectedTab === "all" && (
            <div className="p-6">
              <div className="mb-4">
                <label className="block text-gray-700 mb-2">
                  Filter by Status
                </label>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D326D]"
                >
                  <option value="all">All Statuses</option>
                  <option value="Pending Approval">Pending Approval</option>
                  <option value="Approved">Approved</option>
                  <option value="Checked-In">Checked In</option>
                  <option value="Completed">Completed</option>
                  <option value="Rejected">Rejected</option>
                </select>
              </div>

              {allVisits.length === 0 ? (
                <div className="text-center py-12 text-gray-500">
                  <Users className="w-12 h-12 mx-auto mb-3 opacity-50" />
                  <p>No visits found</p>
                </div>
              ) : (
                <div className="overflow-x-auto border border-gray-200 rounded-xl">
                  <table className="w-full">
                    <thead className="bg-gray-50 border-b border-gray-200">
                      <tr>
                        <th className="px-4 py-3 text-left text-gray-700">Visitor</th>
                        <th className="px-4 py-3 text-left text-gray-700">Visit Type</th>
                        <th className="px-4 py-3 text-left text-gray-700">Host</th>
                        <th className="px-4 py-3 text-left text-gray-700">Status</th>
                        <th className="px-4 py-3 text-left text-gray-700">Check In</th>
                        <th className="px-4 py-3 text-left text-gray-700">Check Out</th>
                        <th className="px-4 py-3 text-left text-gray-700">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      {allVisits.map((visit) => (
                        <tr key={visit.id} className="hover:bg-gray-50">
                          <td className="px-4 py-3 text-gray-900">
                            {visit.visitor_name || "Unknown"}
                          </td>
                          <td className="px-4 py-3 text-gray-600">
                            {visit.visit_type || "N/A"}
                          </td>
                          <td className="px-4 py-3 text-gray-600">
                            {visit.host_staff || "N/A"}
                          </td>
                          <td className="px-4 py-3">
                            {getStatusBadge(visit.status || "")}
                          </td>
                          <td className="px-4 py-3 text-gray-600">
                            {formatTime(visit.check_in_time || undefined)}
                          </td>
                          <td className="px-4 py-3 text-gray-600">
                            {formatTime(visit.check_out_time || undefined)}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex gap-2">
                              <button
                                onClick={() => setSelectedVisit(visit)}
                                className="p-2 text-blue-600 hover:bg-blue-50 rounded transition-colors"
                                title="View Details"
                              >
                                <Eye className="w-4 h-4" />
                              </button>
                              {visit.status === "Checked-In" && (
                                <button
                                  onClick={() => handleCheckOut(visit.id)}
                                  className="px-3 py-1 bg-[#1D326D] text-white rounded hover:bg-[#14285b] transition-colors"
                                >
                                  Check Out
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Visit Details Modal */}
      {selectedVisit && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b border-gray-200">
              <h2 className="text-gray-900">Visit Details</h2>
            </div>
            
            <div className="p-6 space-y-4">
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
                  <p className="text-gray-600 mb-1">Host</p>
                  <p className="text-gray-900">
                    {selectedVisit.host_staff || "N/A"}
                  </p>
                </div>
                <div>
                  <p className="text-gray-600 mb-1">Status</p>
                  <div className="mt-1">
                    {getStatusBadge(selectedVisit.status || "")}
                  </div>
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

            <div className="p-6 border-t border-gray-200">
              <button
                onClick={() => setSelectedVisit(null)}
                className="w-full bg-gray-200 text-gray-700 py-2 rounded-lg hover:bg-gray-300 transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
