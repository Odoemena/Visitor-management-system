import { useMemo, useState, useEffect } from "react";
import {
  FileText,
  ArrowLeft,
  Loader2,
  Settings,
  ClipboardList,
} from "lucide-react";
import { toast, Toaster } from "sonner";
import { supabase } from "../supabase-client";

interface VisitRow {
  id: string;
  visitor_name: string | null;
  phone_number: string | null;
  visit_type: string | null;
  host_staff: string | null;
  check_in_time: string | null;
  check_out_time: string | null;
  status: string | null;
  duration_minutes: number | null;
}

export function AdminPanel({ onBack }: { onBack: () => void }) {
  const [activeTab, setActiveTab] = useState<"visits" | "reports">("visits");
  const [visits, setVisits] = useState<VisitRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("");
  const [nameFilter, setNameFilter] = useState("");
  const [hostFilter, setHostFilter] = useState("");
  const [visitTypeFilter, setVisitTypeFilter] = useState("");
  const [startDateFilter, setStartDateFilter] = useState("");
  const [endDateFilter, setEndDateFilter] = useState("");

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    activeTab,
    statusFilter,
    nameFilter,
    hostFilter,
    visitTypeFilter,
    startDateFilter,
    endDateFilter,
  ]);

  const stats = useMemo(() => {
    const normalize = (value: string | null) => value?.toLowerCase() ?? "";
    const completedVisits = visits.filter(
      (visit) => normalize(visit.status) === "completed",
    );
    const completedDurations = completedVisits
      .map((visit) => visit.duration_minutes)
      .filter((value): value is number => typeof value === "number");
    const avgDuration =
      completedDurations.length > 0
        ? Math.round(
            completedDurations.reduce((sum, value) => sum + value, 0) /
              completedDurations.length,
          )
        : 0;

    const overdueThresholdMs = 8 * 60 * 60 * 1000;
    const nowMs = Date.now();
    const overdueCount = visits.filter((visit) => {
      if (visit.check_out_time) return false;
      if (!visit.check_in_time) return false;
      const checkInMs = new Date(visit.check_in_time).getTime();
      if (Number.isNaN(checkInMs)) return false;
      return nowMs - checkInMs > overdueThresholdMs;
    }).length;

    return {
      total: visits.length,
      checkedIn: visits.filter(
        (visit) => normalize(visit.status) === "checked-in",
      ).length,
      inProgress: visits.filter(
        (visit) => normalize(visit.status) === "checked-in",
      ).length,
      completed: completedVisits.length,
      avgDuration,
      overdue: overdueCount,
    };
  }, [visits]);

  const loadData = async () => {
    setLoading(true);

    if (activeTab === "visits") {
      let query = supabase
        .from("visits")
        .select(
          "id, visitor_name, phone_number, visit_type, host_staff, check_in_time, check_out_time, status, duration_minutes",
        )
        .order("check_in_time", { ascending: false });

      if (statusFilter) {
        query = query.eq("status", statusFilter);
      }

      if (nameFilter.trim()) {
        query = query.ilike("visitor_name", `%${nameFilter.trim()}%`);
      }

      if (hostFilter.trim()) {
        query = query.ilike("host_staff", `%${hostFilter.trim()}%`);
      }

      if (visitTypeFilter.trim()) {
        query = query.ilike("visit_type", `%${visitTypeFilter.trim()}%`);
      }

      if (startDateFilter) {
        const start = new Date(`${startDateFilter}T00:00:00`);
        if (!Number.isNaN(start.getTime())) {
          query = query.gte("check_in_time", start.toISOString());
        }
      }

      if (endDateFilter) {
        const end = new Date(`${endDateFilter}T23:59:59.999`);
        if (!Number.isNaN(end.getTime())) {
          query = query.lte("check_in_time", end.toISOString());
        }
      }

      const { data, error } = await query;
      if (error) {
        setVisits([]);
        toast.error(error.message || "Failed to fetch visits");
      } else {
        setVisits(data || []);
      }
    }

    setLoading(false);
  };

  const handleExportData = async () => {
    const startDate = startDateFilter;
    const endDate = endDateFilter || startDateFilter;

    if (!startDate) {
      toast.error("Select a start date to export");
      return;
    }

    const start = new Date(`${startDate}T00:00:00`).toISOString();
    const end = new Date(`${endDate}T23:59:59.999`).toISOString();

    const { data, error } = await supabase
      .from("visits")
      .select(
        "id, visitor_name, phone_number, visit_type, host_staff, check_in_time, check_out_time, status, duration_minutes",
      )
      .gte("check_in_time", start)
      .lte("check_in_time", end)
      .order("check_in_time", { ascending: false });

    if (error) {
      toast.error("Failed to fetch visit data");
      return;
    }

    let csv =
      "Date,Time,Visitor Name,Company,Phone,Visit Type,Host,Status,Check In,Check Out,Duration\n";

    (data || []).forEach((visit: VisitRow) => {
      const visitorName = visit.visitor_name || "";
      const company = "";
      const phone = visit.phone_number || "";
      const visitType = visit.visit_type || "";
      const host = visit.host_staff || "";
      const checkIn = visit.check_in_time || "";
      const checkOut = visit.check_out_time || "";
      const duration =
        visit.duration_minutes !== null && visit.duration_minutes !== undefined
          ? visit.duration_minutes
          : "";

      const row = [
        checkIn ? new Date(checkIn).toLocaleDateString() : "",
        checkIn ? new Date(checkIn).toLocaleTimeString() : "",
        visitorName,
        company,
        phone,
        visitType,
        host,
        visit.status || "",
        checkIn ? new Date(checkIn).toLocaleTimeString() : "",
        checkOut ? new Date(checkOut).toLocaleTimeString() : "",
        duration,
      ]
        .map((field) => `"${field}"`)
        .join(",");

      csv += row + "\n";
    });

    const blob = new Blob([csv], { type: "text/csv" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const rangeLabel =
      startDate === endDate ? startDate : `${startDate}-to-${endDate}`;
    a.download = `visitor-log-${rangeLabel}.csv`;
    a.click();
    window.URL.revokeObjectURL(url);

    toast.success("Visitor log exported successfully!");
  };

  const handleApprove = async (visitId: string) => {
    const { error } = await supabase
      .from("visits")
      .update({ status: "Approved" })
      .eq("id", visitId);

    if (error) {
      toast.error(error.message || "Failed to approve visit");
      return;
    }

    await loadData();
    toast.success("Visit approved");
  };

  const handleReject = async (visitId: string) => {
    const { error } = await supabase
      .from("visits")
      .update({ status: "Rejected" })
      .eq("id", visitId);

    if (error) {
      toast.error(error.message || "Failed to reject visit");
      return;
    }

    await loadData();
    toast.success("Visit rejected");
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

    await loadData();
    toast.success("Visitor checked out successfully");
  };

  const tabBtn = (tab: typeof activeTab, label: string, Icon: any) => {
    const isActive = activeTab === tab;
    return (
      <button
        key={tab}
        onClick={() => setActiveTab(tab)}
        className={`px-6 py-4 border-b-2 transition-colors whitespace-nowrap flex items-center gap-2 ${
          isActive
            ? "border-[#CC9333] text-[#1D326D]"
            : "border-transparent text-[#969698] hover:text-white"
        }`}
      >
        <Icon className="w-4 h-4" />
        {label}
      </button>
    );
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#1D326D] to-[#0f1f4d]">
      {/* Back Button (keep same pattern) */}
      <button
        onClick={onBack}
        className="fixed top-4 left-4 z-50 flex items-center gap-2 px-3 py-1.5 text-sm bg-white text-[#1D326D] rounded-lg shadow hover:bg-gray-50 transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Home
      </button>

      <Toaster position="top-right" richColors />

      <div className="max-w-7xl mx-auto px-6 py-10">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 bg-white/10 rounded-xl flex items-center justify-center">
              <Settings className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-white text-3xl font-semibold">Admin Panel</h1>
              <p className="text-[#969698] mt-1">
                Visit activity and reporting
              </p>
            </div>
          </div>
        </div>

        {/* Main Card */}
        <div className="bg-white rounded-2xl shadow-lg border-t-4 border-[#CC9333] overflow-hidden">
          {/* Tabs */}
          <div className="bg-[#14285b]">
            <div className="flex overflow-x-auto">
              {tabBtn("visits", "Visits", ClipboardList)}
              {tabBtn("reports", "Reports", FileText)}
            </div>
          </div>

          {/* Visits Tab */}
          {activeTab === "visits" && (
            <div className="p-6">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-4 mb-6">
                <div className="bg-[#f8fafc] border border-gray-200 rounded-xl p-4">
                  <p className="text-sm text-gray-600">Total Visits</p>
                  <p className="text-2xl text-[#1D326D] mt-1">{stats.total}</p>
                </div>
                <div className="bg-[#f8fafc] border border-gray-200 rounded-xl p-4">
                  <p className="text-sm text-gray-600">Checked-In</p>
                  <p className="text-2xl text-[#1D326D] mt-1">
                    {stats.checkedIn}
                  </p>
                </div>
                <div className="bg-[#f8fafc] border border-gray-200 rounded-xl p-4">
                  <p className="text-sm text-gray-600">In Progress</p>
                  <p className="text-2xl text-[#1D326D] mt-1">
                    {stats.inProgress}
                  </p>
                </div>
                <div className="bg-[#f8fafc] border border-gray-200 rounded-xl p-4">
                  <p className="text-sm text-gray-600">Completed</p>
                  <p className="text-2xl text-[#1D326D] mt-1">
                    {stats.completed}
                  </p>
                </div>
                <div className="bg-[#f8fafc] border border-gray-200 rounded-xl p-4">
                  <p className="text-sm text-gray-600">Avg Duration</p>
                  <p className="text-2xl text-[#1D326D] mt-1">
                    {stats.avgDuration}m
                  </p>
                </div>
                <div className="bg-[#fff7ed] border border-[#fed7aa] rounded-xl p-4">
                  <p className="text-sm text-[#9a3412]">Overdue</p>
                  <p className="text-2xl text-[#9a3412] mt-1">
                    {stats.overdue}
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-4 mb-6">
                <div className="flex items-center justify-between">
                  <h2 className="text-[#1D326D] text-xl">Visits</h2>
                  <button
                    onClick={loadData}
                    className="px-4 py-2 bg-[#1D326D] text-white rounded-lg hover:bg-[#14285b] transition-colors"
                  >
                    Refresh
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-gray-700 mb-2">Status</label>
                    <select
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D326D]"
                    >
                      <option value="">All</option>
                      <option value="Pending Approval">Pending Approval</option>
                      <option value="Approved">Approved</option>
                      <option value="Checked-In">Checked-In</option>
                      <option value="Completed">Completed</option>
                      <option value="Rejected">Rejected</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-gray-700 mb-2">
                      Visitor Name
                    </label>
                    <input
                      type="text"
                      value={nameFilter}
                      onChange={(e) => setNameFilter(e.target.value)}
                      placeholder="Search by name"
                      className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D326D]"
                    />
                  </div>
                  <div className="flex items-end">
                    <button
                      onClick={() => {
                        setStatusFilter("");
                        setNameFilter("");
                        setHostFilter("");
                        setVisitTypeFilter("");
                        setStartDateFilter("");
                        setEndDateFilter("");
                      }}
                      className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors w-full"
                    >
                      Clear Filters
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-gray-700 mb-2">
                      Host Staff
                    </label>
                    <input
                      type="text"
                      value={hostFilter}
                      onChange={(e) => setHostFilter(e.target.value)}
                      placeholder="Search by host"
                      className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D326D]"
                    />
                  </div>
                  <div>
                    <label className="block text-gray-700 mb-2">
                      Visit Type
                    </label>
                    <input
                      type="text"
                      value={visitTypeFilter}
                      onChange={(e) => setVisitTypeFilter(e.target.value)}
                      placeholder="Search by visit type"
                      className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D326D]"
                    />
                  </div>
                  <div>
                    <label className="block text-gray-700 mb-2">
                      Start Date
                    </label>
                    <input
                      type="date"
                      value={startDateFilter}
                      onChange={(e) => setStartDateFilter(e.target.value)}
                      className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D326D]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-gray-700 mb-2">End Date</label>
                    <input
                      type="date"
                      value={endDateFilter}
                      onChange={(e) => setEndDateFilter(e.target.value)}
                      className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D326D]"
                    />
                  </div>
                </div>
              </div>

              {loading ? (
                <div className="text-center py-10">
                  <Loader2 className="w-6 h-6 animate-spin text-[#1D326D] mx-auto" />
                </div>
              ) : visits.length === 0 ? (
                <div className="bg-gray-50 border border-gray-200 rounded-xl p-6 text-gray-600">
                  No visits found yet.
                </div>
              ) : (
                <div className="overflow-x-auto border border-gray-200 rounded-xl">
                  <table className="w-full">
                    <thead className="bg-gray-50 border-b border-gray-200">
                      <tr>
                        <th className="px-4 py-3 text-left text-gray-700">
                          Visitor
                        </th>
                        <th className="px-4 py-3 text-left text-gray-700">
                          Phone
                        </th>
                        <th className="px-4 py-3 text-left text-gray-700">
                          Visit Type
                        </th>
                        <th className="px-4 py-3 text-left text-gray-700">
                          Host
                        </th>
                        <th className="px-4 py-3 text-left text-gray-700">
                          Status
                        </th>
                        <th className="px-4 py-3 text-left text-gray-700">
                          Created
                        </th>
                        <th className="px-4 py-3 text-left text-gray-700">
                          Check In
                        </th>
                        <th className="px-4 py-3 text-left text-gray-700">
                          Check Out
                        </th>
                        <th className="px-4 py-3 text-left text-gray-700">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      {visits.map((visit) => {
                        const visitorName = visit.visitor_name || "N/A";
                        const phone = visit.phone_number || "N/A";
                        const visitType = visit.visit_type || "N/A";
                        const host = visit.host_staff || "N/A";
                        const checkIn = visit.check_in_time || "";
                        const checkOut = visit.check_out_time || "";

                        return (
                          <tr key={visit.id} className="hover:bg-gray-50">
                            <td className="px-4 py-3 text-[#1D326D]">
                              {visitorName}
                            </td>
                            <td className="px-4 py-3 text-gray-600">{phone}</td>
                            <td className="px-4 py-3 text-gray-600">
                              {visitType}
                            </td>
                            <td className="px-4 py-3 text-gray-600">{host}</td>
                            <td className="px-4 py-3 text-gray-600">
                              {visit.status || "N/A"}
                            </td>
                            <td className="px-4 py-3 text-gray-600">
                              {checkIn
                                ? new Date(checkIn).toLocaleString()
                                : "N/A"}
                            </td>
                            <td className="px-4 py-3 text-gray-600">
                              {checkIn
                                ? new Date(checkIn).toLocaleTimeString()
                                : "N/A"}
                            </td>
                            <td className="px-4 py-3 text-gray-600">
                              {checkOut
                                ? new Date(checkOut).toLocaleTimeString()
                                : "N/A"}
                            </td>
                            <td className="px-4 py-3 text-gray-600">
                              {visit.status === "Pending Approval" ? (
                                <div className="flex gap-2">
                                  <button
                                    onClick={() => handleApprove(visit.id)}
                                    className="px-3 py-1 bg-[#1D326D] text-white rounded hover:bg-[#14285b] transition-colors"
                                  >
                                    Approve
                                  </button>
                                  <button
                                    onClick={() => handleReject(visit.id)}
                                    className="px-3 py-1 bg-[#8B1E3F] text-white rounded hover:bg-[#6f1731] transition-colors"
                                  >
                                    Reject
                                  </button>
                                </div>
                              ) : visit.status === "Checked-In" ? (
                                <button
                                  onClick={() => handleCheckOut(visit.id)}
                                  className="px-3 py-1 bg-[#1D326D] text-white rounded hover:bg-[#14285b] transition-colors"
                                >
                                  Check Out
                                </button>
                              ) : !visit.check_out_time &&
                                visit.check_in_time &&
                                Date.now() -
                                  new Date(visit.check_in_time).getTime() >
                                  8 * 60 * 60 * 1000 ? (
                                <button
                                  onClick={() => handleCheckOut(visit.id)}
                                  className="px-3 py-1 bg-[#9a3412] text-white rounded hover:bg-[#7a2a0f] transition-colors"
                                >
                                  Check Out Overdue
                                </button>
                              ) : (
                                "-"
                              )}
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

          {/* Reports Tab */}
          {activeTab === "reports" && (
            <div className="p-6">
              <h2 className="text-[#1D326D] text-xl mb-6">Export Reports</h2>

              <div className="space-y-4">
                <div className="border border-gray-200 rounded-xl p-6">
                  <h3 className="text-[#1D326D] mb-2">Daily Visitor Log</h3>
                  <p className="text-gray-600 mb-4">
                    Export today's visitor log to CSV format
                  </p>
                  <button
                    onClick={handleExportData}
                    className="px-6 py-2 bg-[#1D326D] text-white rounded-lg hover:bg-[#14285b] transition-colors flex items-center gap-2"
                  >
                    <FileText className="w-4 h-4" />
                    Export Visit Log
                  </button>
                </div>

                <div className="border border-gray-200 rounded-xl p-6 bg-gray-50">
                  <h3 className="text-[#1D326D] mb-2">Additional Reports</h3>
                  <p className="text-gray-600">
                    More reporting features can be added here, such as:
                  </p>
                  <ul className="list-disc list-inside text-gray-600 mt-2 space-y-1">
                    <li>Monthly visitor summary</li>
                    <li>Visit type analytics</li>
                    <li>Average visit duration</li>
                    <li>Peak hours analysis</li>
                  </ul>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer spacing */}
        <div className="h-10" />
      </div>
    </div>
  );
}
