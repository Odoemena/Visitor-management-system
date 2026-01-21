import { useState, useEffect } from "react";
import { visitsApi } from "../utils/api";
import {
  FileText,
  ArrowLeft,
  Loader2,
  Settings,
  ClipboardList,
} from "lucide-react";
import { toast, Toaster } from "sonner";

export function AdminPanel({ onBack }: { onBack: () => void }) {
  const [activeTab, setActiveTab] = useState<"visits" | "reports">("visits");
  const [visits, setVisits] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("");
  const [dateFilter, setDateFilter] = useState("");

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, statusFilter, dateFilter]);

  const loadData = async () => {
    setLoading(true);

    if (activeTab === "visits") {
      const response = await visitsApi.getAll({
        status: statusFilter || undefined,
        date: dateFilter || undefined,
      });
      if (response.success && response.data) {
        const visitList = Array.isArray(response.data)
          ? response.data
          : response.data.visits || [];
        setVisits(visitList);
      } else {
        setVisits([]);
        toast.error(response.error || "Failed to fetch visits");
      }
    }

    setLoading(false);
  };

  const handleExportData = async () => {
    const today = new Date().toISOString().split("T")[0];
    const response = await visitsApi.getAll({ date: today });

    if (!response.success || !response.data) {
      toast.error("Failed to fetch visit data");
      return;
    }

    const visits = Array.isArray(response.data)
      ? response.data
      : response.data.visits || [];

    let csv =
      "Date,Time,Visitor Name,Company,Phone,Visit Type,Host,Status,Check In,Check Out,Duration\n";

    visits.forEach((visit: any) => {
      const visitorName = visit.visitor?.name || visit.visitorName || "";
      const company = visit.visitor?.company || visit.organization || "";
      const phone = visit.visitor?.phone || visit.phone || "";
      const visitType = visit.visit_type?.name || visit.visitType || "";
      const host = visit.host_staff?.name || visit.staffName || "";
      const createdAt = visit.created_at || visit.createdAt || "";
      const checkIn = visit.check_in_time || visit.checkedInAt || "";
      const checkOut = visit.check_out_time || visit.checkedOutAt || "";
      const duration = visit.duration_minutes || visit.duration || "";

      const row = [
        createdAt ? new Date(createdAt).toLocaleDateString() : "",
        createdAt ? new Date(createdAt).toLocaleTimeString() : "",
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
    a.download = `visitor-log-${today}.csv`;
    a.click();
    window.URL.revokeObjectURL(url);

    toast.success("Visitor log exported successfully!");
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
        className="fixed top-6 left-6 z-50 flex items-center gap-2 px-4 py-2 bg-white text-[#1D326D] rounded-lg shadow hover:bg-gray-50 transition-colors"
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
                    <label className="block text-gray-700 mb-2">Date</label>
                    <input
                      type="date"
                      value={dateFilter}
                      onChange={(e) => setDateFilter(e.target.value)}
                      className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D326D]"
                    />
                  </div>
                  <div className="flex items-end">
                    <button
                      onClick={() => {
                        setStatusFilter("");
                        setDateFilter("");
                      }}
                      className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors w-full"
                    >
                      Clear Filters
                    </button>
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
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      {visits.map((visit) => {
                        const visitorName =
                          visit.visitor?.name || visit.visitorName || "N/A";
                        const phone = visit.visitor?.phone || visit.phone || "N/A";
                        const visitType =
                          visit.visit_type?.name || visit.visitType || "N/A";
                        const host =
                          visit.host_staff?.name || visit.staffName || "N/A";
                        const createdAt = visit.created_at || visit.createdAt || "";
                        const checkIn = visit.check_in_time || visit.checkedInAt || "";
                        const checkOut =
                          visit.check_out_time || visit.checkedOutAt || "";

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
                              {createdAt
                                ? new Date(createdAt).toLocaleString()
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
                    Export Today's Log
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
