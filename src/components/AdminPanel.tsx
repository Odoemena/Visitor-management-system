import { useMemo, useState, useEffect } from "react";
import {
  FileText,
  Loader2,
  Settings,
  ClipboardList,
  List,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  X,
  CheckCircle,
  Users,
  Clock,
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Facebook,
  Instagram,
  Linkedin,
  Twitter,
  Search,
  Download,
  Calendar,
} from "lucide-react";
import { toast, Toaster } from "sonner";
import { supabase } from "../supabase-client";
import { projectId, publicAnonKey } from "../utils/supabase/info";
import {
  checkoutVisitFromApi,
  fetchReportSummaryFromApi,
  fetchVisitsPageFromApi,
  fetchVisitsFromApi,
  type ReportSummaryResponse,
  type VisitRecord,
  type VisitStatus,
} from "../utils/server-api";
import logo from "../assets/fmdq-logo 2.png";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/pop-over";

interface VisitRow {
  id: string;
  visitor_name: string | null;
  phone_number: string | null;
  description: string | null;
  visit_type: string | null;
  host_staff: string | null;
  check_in_time: string | null;
  check_out_time: string | null;
  status: string | null;
  duration_minutes: number | null;
  decision_reason: string | null;
}

interface VisitAnalyticsRow {
  id: string;
  status: string | null;
  check_in_time: string | null;
  check_out_time: string | null;
  duration_minutes: number | null;
  visit_type: string | null;
}

interface DailyTrendPoint {
  date: string;
  count: number;
}

interface AuditLog {
  id: string;
  action: string;
  userId: string | null;
  userName?: string | null;
  details: Record<string, unknown> | null;
  timestamp: string;
}

export function AdminPanel({
  onBack: _onBack,
  onSignOut: _onSignOut,
}: {
  onBack: () => void;
  onSignOut?: () => void;
}) {
  type AnalyticsRange = "daily" | "weekly" | "monthly" | "total";
  type ReportRange = "daily" | "weekly" | "monthly" | "total";
  const [activeTab, setActiveTab] = useState<"visits" | "reports" | "audit">(
    "visits",
  );
  const [isVisitsRangeOpen, setIsVisitsRangeOpen] = useState(false);
  const [isStatusFilterOpen, setIsStatusFilterOpen] = useState(false);
  const [isReportRangeOpen, setIsReportRangeOpen] = useState(false);
  const [visits, setVisits] = useState<VisitRow[]>([]);
  const [analyticsRange, setAnalyticsRange] = useState<AnalyticsRange>("daily");
  const [analyticsVisits, setAnalyticsVisits] = useState<VisitAnalyticsRow[]>(
    [],
  );
  const [reportRange, setReportRange] = useState<ReportRange>("daily");
  const [reportSummary, setReportSummary] = useState<ReportSummaryResponse>({
    totals: {
      total: 0,
      pending: 0,
      approved: 0,
      rejected: 0,
      completed: 0,
    },
    avgDuration: 0,
    visitTypes: [],
    peakHours: [],
    hourlyBuckets: Array.from({ length: 24 }, (_, hour) => ({
      hour,
      count: 0,
    })),
    trend30d: [],
    monthlyTrend12m: [],
  });
  const [last30DayTrend, setLast30DayTrend] = useState<DailyTrendPoint[]>([]);
  const [trendLoading, setTrendLoading] = useState(false);
  const [reportStartDate, setReportStartDate] = useState("");
  const [reportEndDate, setReportEndDate] = useState("");
  const [reportStartMonth, setReportStartMonth] = useState<Date>(new Date());
  const [reportEndMonth, setReportEndMonth] = useState<Date>(new Date());
  const [isReportStartCalendarOpen, setIsReportStartCalendarOpen] =
    useState(false);
  const [isReportEndCalendarOpen, setIsReportEndCalendarOpen] = useState(false);
  const [confirmAction, setConfirmAction] = useState<{
    id: string;
    type: "approve" | "reject" | "checkout";
    name: string;
  } | null>(null);
  const [resultModal, setResultModal] = useState<{
    title: string;
    message: string;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [visitsPage, setVisitsPage] = useState(1);
  const [visitsPageSize] = useState(50);
  const [visitsTotal, setVisitsTotal] = useState(0);
  const [visitsTotalPages, setVisitsTotalPages] = useState(1);
  const [statusFilter, setStatusFilter] = useState("");
  const [nameFilter, setNameFilter] = useState("");
  const [hostFilter, setHostFilter] = useState("");
  const [visitTypeFilter, setVisitTypeFilter] = useState("");
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditError, setAuditError] = useState("");
  const [openAuditDetailsId, setOpenAuditDetailsId] = useState<string | null>(
    null,
  );
  const [auditPage, setAuditPage] = useState(1);
  const [auditPageSize] = useState(20);
  const [auditFilter, setAuditFilter] = useState("");
  const [auditStartDate, setAuditStartDate] = useState("");
  const [auditEndDate, setAuditEndDate] = useState("");
  const [auditStartMonth, setAuditStartMonth] = useState<Date>(new Date());
  const [auditEndMonth, setAuditEndMonth] = useState<Date>(new Date());
  const [isAuditStartCalendarOpen, setIsAuditStartCalendarOpen] =
    useState(false);
  const [isAuditEndCalendarOpen, setIsAuditEndCalendarOpen] = useState(false);
  const [showScrollNav, setShowScrollNav] = useState(false);
  const [showScrollUp, setShowScrollUp] = useState(false);
  const [isScrolling, setIsScrolling] = useState(false);
  const apiBaseUrl = `https://${projectId}.supabase.co/functions/v1/server`;

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    loadAnalytics();
  }, [analyticsRange]);

  useEffect(() => {
    if (activeTab === "reports") {
      loadReports();
    }
  }, [activeTab, reportRange, reportStartDate, reportEndDate]);

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    activeTab,
    statusFilter,
    nameFilter,
    hostFilter,
    visitTypeFilter,
    visitsPage,
  ]);

  useEffect(() => {
    setVisitsPage(1);
  }, [statusFilter, nameFilter, hostFilter, visitTypeFilter]);

  useEffect(() => {
    setAuditPage(1);
    setOpenAuditDetailsId(null);
  }, [auditFilter, auditStartDate, auditEndDate]);

  useEffect(() => {
    if (activeTab === "audit") {
      loadAuditLogs();
    }
  }, [activeTab]);

  useEffect(() => {
    let ticking = false;
    let scrollStopTimer: ReturnType<typeof setTimeout> | null = null;

    const updateScrollNav = () => {
      const scrollTop =
        window.scrollY || document.documentElement.scrollTop || 0;
      const docHeight = document.documentElement.scrollHeight;
      const viewportHeight = window.innerHeight;
      const maxScroll = Math.max(0, docHeight - viewportHeight);
      const canScroll = maxScroll > 120;
      const nearBottom = canScroll && scrollTop >= maxScroll - 120;

      setShowScrollNav(canScroll);
      setShowScrollUp(nearBottom);
      ticking = false;
    };

    const onScrollOrResize = () => {
      setIsScrolling(true);
      if (scrollStopTimer) {
        clearTimeout(scrollStopTimer);
      }
      scrollStopTimer = setTimeout(() => {
        setIsScrolling(false);
      }, 3600);

      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(updateScrollNav);
    };

    updateScrollNav();
    window.addEventListener("scroll", onScrollOrResize, { passive: true });
    window.addEventListener("resize", onScrollOrResize);

    return () => {
      if (scrollStopTimer) {
        clearTimeout(scrollStopTimer);
      }
      window.removeEventListener("scroll", onScrollOrResize);
      window.removeEventListener("resize", onScrollOrResize);
    };
  }, []);

  const handleScrollNavClick = () => {
    if (showScrollUp) {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    const scrollTarget = Math.max(
      0,
      document.documentElement.scrollHeight - window.innerHeight,
    );
    window.scrollTo({ top: scrollTarget, behavior: "smooth" });
  };

  const stats = useMemo(() => {
    const source = analyticsVisits;
    const normalize = (value: string | null) => value?.toLowerCase() ?? "";
    const completedVisits = source.filter(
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
    const overdueCount = source.filter((visit) => {
      if (visit.check_out_time) return false;
      if (!visit.check_in_time) return false;
      const checkInMs = new Date(visit.check_in_time).getTime();
      if (Number.isNaN(checkInMs)) return false;
      return nowMs - checkInMs > overdueThresholdMs;
    }).length;

    return {
      total: source.length,
      checkedIn: source.filter((visit) =>
        ["approved", "checked-in", "completed"].includes(
          normalize(visit.status),
        ),
      ).length,
      inProgress: source.filter((visit) =>
        ["pending approval", "approved", "checked-in"].includes(
          normalize(visit.status),
        ),
      ).length,
      completed: completedVisits.length,
      avgDuration,
      overdue: overdueCount,
    };
  }, [analyticsVisits]);

  const totalVisits = stats.total || 0;
  const ratio = (value: number) =>
    totalVisits > 0
      ? Math.min(100, Math.round((value / totalVisits) * 100))
      : 0;

  const analyticsCards = [
    {
      label: "Total Visits",
      value: stats.total,
      tone: "from-[#E8F0FF] to-white border-[#C8D8FF]",
      valueTone: "text-[#1D326D]",
      progressTone: "bg-[#1D326D]",
      icon: Users,
      percent: 100,
    },
    {
      label: "Checked-In",
      value: stats.checkedIn,
      tone: "from-[#E8F7EF] to-white border-[#C8E8D6]",
      valueTone: "text-[#206C3A]",
      progressTone: "bg-[#2C761A]",
      icon: CheckCircle,
      percent: ratio(stats.checkedIn),
    },
    {
      label: "In Progress",
      value: stats.inProgress,
      tone: "from-[#E8F5FF] to-white border-[#CBE8FF]",
      valueTone: "text-[#0F5E91]",
      progressTone: "bg-[#21A5D3]",
      icon: Clock,
      percent: ratio(stats.inProgress),
    },
    {
      label: "Completed",
      value: stats.completed,
      tone: "from-[#EEF7FF] to-white border-[#D6E8FF]",
      valueTone: "text-[#1D326D]",
      progressTone: "bg-[#1D326D]",
      icon: CheckCircle,
      percent: ratio(stats.completed),
    },
    {
      label: "Avg Duration",
      value: `${stats.avgDuration}m`,
      tone: "from-[#F5F3FF] to-white border-[#E3DAFF]",
      valueTone: "text-[#4C2E8A]",
      progressTone: "bg-[#6C49B8]",
      icon: Clock,
      percent: ratio(stats.completed),
    },
    {
      label: "Overdue",
      value: stats.overdue,
      tone: "from-[#FFF4ED] to-white border-[#FFD8BF]",
      valueTone: "text-[#9A3412]",
      progressTone: "bg-[#C2410C]",
      icon: AlertCircle,
      percent: ratio(stats.overdue),
    },
  ];

  const reportSummaryCards = [
    {
      label: "Total Visits",
      value: reportSummary.totals.total,
      tone: "text-[#1D326D]",
    },
    {
      label: "In Progress",
      value: reportSummary.totals.pending + reportSummary.totals.approved,
      tone: "text-[#A05A00]",
    },
    {
      label: "Approved",
      value: reportSummary.totals.approved,
      tone: "text-[#0F5E91]",
    },
    {
      label: "Rejected",
      value: reportSummary.totals.rejected,
      tone: "text-[#B42318]",
    },
    {
      label: "Completed",
      value: reportSummary.totals.completed,
      tone: "text-[#206C3A]",
    },
  ];
  const maxVisitTypeCount = Math.max(
    1,
    ...reportSummary.visitTypes.map((item) => item.count),
  );
  const maxTrendCount = Math.max(
    1,
    ...last30DayTrend.map((item) => item.count),
  );
  const monthlyTrend = reportSummary.monthlyTrend12m ?? [];
  const maxMonthlyTrendCount = Math.max(
    1,
    ...monthlyTrend.map((item) => item.count),
  );
  const currentMonthPoint = monthlyTrend[monthlyTrend.length - 1] ?? null;
  const previousMonthPoint = monthlyTrend[monthlyTrend.length - 2] ?? null;
  const monthlyDelta =
    (currentMonthPoint?.count ?? 0) - (previousMonthPoint?.count ?? 0);
  const monthlyDeltaPercent =
    previousMonthPoint && previousMonthPoint.count > 0
      ? Math.round((monthlyDelta / previousMonthPoint.count) * 100)
      : currentMonthPoint && currentMonthPoint.count > 0
        ? 100
        : 0;
  const topVisitType = reportSummary.visitTypes[0] ?? null;
  const topPeakHour = reportSummary.peakHours[0] ?? null;
  const completionRate =
    reportSummary.totals.total > 0
      ? Math.round(
          (reportSummary.totals.completed / reportSummary.totals.total) * 100,
        )
      : 0;
  const avgDurationHours = Math.floor(reportSummary.avgDuration / 60);
  const avgDurationMinutes = reportSummary.avgDuration % 60;
  const durationNarrative =
    reportSummary.avgDuration >= 180
      ? "Long average visits"
      : reportSummary.avgDuration >= 90
        ? "Moderate average visits"
        : "Short average visits";
  const statusSegments = [
    {
      label: "Pending",
      value: reportSummary.totals.pending,
      color: "#A05A00",
      bg: "bg-[#FFF7E8]",
    },
    {
      label: "Approved",
      value: reportSummary.totals.approved,
      color: "#0F5E91",
      bg: "bg-[#E8F5FF]",
    },
    {
      label: "Rejected",
      value: reportSummary.totals.rejected,
      color: "#B42318",
      bg: "bg-[#FDECEC]",
    },
    {
      label: "Completed",
      value: reportSummary.totals.completed,
      color: "#206C3A",
      bg: "bg-[#E8F5EA]",
    },
  ];
  const statusTotal = Math.max(1, reportSummary.totals.total);
  let statusStart = 0;
  const statusGradient =
    reportSummary.totals.total === 0
      ? "conic-gradient(#E6ECF6 0deg 360deg)"
      : `conic-gradient(${statusSegments
          .map((segment) => {
            const portion = (segment.value / statusTotal) * 360;
            const from = statusStart;
            const to = statusStart + portion;
            statusStart = to;
            return `${segment.color} ${from}deg ${to}deg`;
          })
          .join(", ")})`;
  const hourlyBuckets = reportSummary.hourlyBuckets;
  const maxHourlyBucketCount = Math.max(
    1,
    ...hourlyBuckets.map((bucket) => bucket.count),
  );
  const busiestWindow =
    hourlyBuckets
      .filter((bucket) => bucket.count === maxHourlyBucketCount)
      .find((bucket) => bucket.count > 0) ?? null;
  const formatMonthKeyLabel = (monthKey: string) => {
    const [yearRaw, monthRaw] = monthKey.split("-");
    const year = Number(yearRaw);
    const month = Number(monthRaw);
    if (!year || !month) return monthKey;
    return new Date(year, month - 1, 1).toLocaleDateString(undefined, {
      month: "long",
      year: "numeric",
    });
  };

  const getAnalyticsRange = (range: AnalyticsRange) => {
    const now = new Date();
    if (range === "daily") {
      const day = now.toISOString().split("T")[0];
      return {
        start: new Date(`${day}T00:00:00`).toISOString(),
        end: new Date(`${day}T23:59:59.999`).toISOString(),
      };
    }

    if (range === "weekly") {
      const day = now.getDay();
      const diff = now.getDate() - day + (day === 0 ? -6 : 1);
      const start = new Date(now);
      start.setDate(diff);
      start.setHours(0, 0, 0, 0);

      const end = new Date(start);
      end.setDate(start.getDate() + 6);
      end.setHours(23, 59, 59, 999);
      return { start: start.toISOString(), end: end.toISOString() };
    }

    if (range === "monthly") {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      start.setHours(0, 0, 0, 0);
      const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
      end.setHours(23, 59, 59, 999);
      return { start: start.toISOString(), end: end.toISOString() };
    }

    return null;
  };

  const loadData = async () => {
    setLoading(true);

    if (activeTab === "visits") {
      try {
        const now = new Date();
        const startDate = new Date(now);
        startDate.setDate(now.getDate() - 29);
        startDate.setHours(0, 0, 0, 0);
        now.setHours(23, 59, 59, 999);

        const payload = await fetchVisitsPageFromApi({
          status: statusFilter ? (statusFilter as VisitStatus) : undefined,
          visitorName: nameFilter,
          hostStaff: hostFilter,
          visitType: visitTypeFilter,
          start: startDate.toISOString(),
          end: now.toISOString(),
          page: visitsPage,
          pageSize: visitsPageSize,
        });
        setVisits((payload.visits || []) as VisitRow[]);
        setVisitsTotal(payload.total || 0);
        setVisitsTotalPages(payload.totalPages || 1);
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Failed to fetch visits";
        setVisits([]);
        setVisitsTotal(0);
        setVisitsTotalPages(1);
        toast.error(message);
      }
    }

    setLoading(false);
  };

  const loadAnalytics = async () => {
    const range = getAnalyticsRange(analyticsRange);
    try {
      const data = await fetchVisitsFromApi({
        start: range?.start,
        end: range?.end,
      });
      setAnalyticsVisits(
        (data || []).map((visit) => ({
          id: visit.id,
          status: visit.status,
          check_in_time: visit.check_in_time,
          check_out_time: visit.check_out_time,
          duration_minutes: visit.duration_minutes,
          visit_type: visit.visit_type,
        })),
      );
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to fetch analytics";
      setAnalyticsVisits([]);
      toast.error(message);
      return;
    }
  };

  const loadReports = async () => {
    setTrendLoading(true);
    try {
      const summary = await fetchReportSummaryFromApi({
        range: reportRange,
        startDate: reportStartDate || undefined,
        endDate: reportEndDate || undefined,
      });
      setReportSummary(summary);
      setLast30DayTrend(summary.trend30d ?? []);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Failed to fetch report analytics";
      setReportSummary({
        totals: {
          total: 0,
          pending: 0,
          approved: 0,
          rejected: 0,
          completed: 0,
        },
        avgDuration: 0,
        visitTypes: [],
        peakHours: [],
        hourlyBuckets: Array.from({ length: 24 }, (_, hour) => ({
          hour,
          count: 0,
        })),
        trend30d: [],
        monthlyTrend12m: [],
      });
      setLast30DayTrend([]);
      setTrendLoading(false);
      toast.error(message);
      return;
    } finally {
      setTrendLoading(false);
    }
  };

  const loadAuditLogs = async () => {
    setAuditLoading(true);
    setAuditError("");

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData.session?.access_token;
      const roleSessionRaw =
        typeof window !== "undefined"
          ? window.localStorage.getItem("vms_role_session")
          : null;
      const roleSession = roleSessionRaw ? JSON.parse(roleSessionRaw) : null;

      const headers: Record<string, string> = {
        apikey: publicAnonKey,
      };
      if (accessToken) {
        headers.Authorization = `Bearer ${accessToken}`;
      } else if (roleSession?.email && roleSession?.role) {
        headers["x-role-email"] = roleSession.email;
        headers["x-role"] = roleSession.role;
      } else {
        setAuditError("Audit log requires an authenticated admin session.");
        setAuditLogs([]);
        setAuditLoading(false);
        return;
      }

      const response = await fetch(`${apiBaseUrl}/audit`, { headers });

      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload?.error || "Failed to load audit logs");
      }

      setAuditLogs(payload?.logs ?? []);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to load audit logs";
      setAuditError(message);
      setAuditLogs([]);
    } finally {
      setAuditLoading(false);
    }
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

  const handleExportData = async () => {
    const reportRangeDates = getAnalyticsRange(reportRange);
    const startDate =
      reportStartDate || reportRangeDates?.start?.split("T")[0] || "";
    const endDate =
      reportEndDate || reportRangeDates?.end?.split("T")[0] || startDate;

    if (!startDate) {
      toast.error("Select a start date to export");
      return;
    }

    const start = new Date(`${startDate}T00:00:00`).toISOString();
    const end = new Date(`${endDate}T23:59:59.999`).toISOString();

    let data: VisitRecord[] = [];
    try {
      data = await fetchVisitsFromApi({
        start,
        end,
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to fetch visit data";
      toast.error(message);
      return;
    }

    let csv =
      "Date,Time,Visitor Name,Phone,Visit Type,Host,Status,Check In,Check Out,Duration (minutes)\n";

    (data || []).forEach((visit: VisitRow) => {
      const visitorName = visit.visitor_name || "";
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
        checkIn
          ? new Date(checkIn).toLocaleDateString(undefined, {
              month: "long",
              day: "numeric",
              year: "numeric",
            })
          : "",
        checkIn
          ? new Date(checkIn).toLocaleTimeString(undefined, {
              hour: "numeric",
              minute: "2-digit",
            })
          : "",
        visitorName,
        phone,
        visitType,
        host,
        visit.status || "",
        checkIn
          ? new Date(checkIn).toLocaleTimeString(undefined, {
              hour: "numeric",
              minute: "2-digit",
            })
          : "",
        checkOut
          ? new Date(checkOut).toLocaleTimeString(undefined, {
              hour: "numeric",
              minute: "2-digit",
            })
          : "",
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
    const trimmedReason = "Approved by frontdesk";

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
      body: JSON.stringify({ reason: trimmedReason }),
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
    toast.success("Visit approved");
    void loadData();
    void sendDecisionNotification(visitId, "Approved", trimmedReason);
  };

  const handleReject = async (visitId: string) => {
    const trimmedReason = "Rejected by frontdesk";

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
      message: `You rejected ${confirmAction?.name || "this visitor"}.`,
    });
    toast.success("Visit rejected");
    void loadData();
    void sendDecisionNotification(visitId, "Rejected", trimmedReason);
  };

  const sendDecisionNotification = async (
    visitId: string,
    decision: "Approved" | "Rejected",
    reason: string,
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
        body: JSON.stringify({ visitId, decision, reason }),
      });
    } catch {
      // Ignore notification failures to keep primary workflow responsive.
    }
  };

  const handleCheckOut = async (visitId: string) => {
    try {
      const payload = await checkoutVisitFromApi(visitId);
      const durationMinutes = payload?.visit?.duration_minutes ?? null;
      await loadData();
      await writeAuditLog("visit_checkout", {
        visitId,
        duration: durationMinutes,
        source: "admin_panel",
      });
      toast.success("Visitor checked out successfully");
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to check out visitor";
      toast.error(message);
      return;
    }
  };

  const parseDateOnly = (value: string) => {
    if (!value) return null;
    const [yearRaw, monthRaw, dayRaw] = value.split("-");
    const year = Number(yearRaw);
    const month = Number(monthRaw);
    const day = Number(dayRaw);
    if (!year || !month || !day) return null;
    const parsed = new Date(year, month - 1, day);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  };

  const toDateOnly = (date: Date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };

  const formatDateLabel = (value: string) => {
    const parsed = parseDateOnly(value);
    if (!parsed) return "Select date";
    return parsed.toLocaleDateString(undefined, {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  };

  const formatTrendDateLabel = (value: string) => {
    const parsed = parseDateOnly(value);
    if (!parsed) return value;
    return parsed.toLocaleDateString(undefined, {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  };

  const buildMonthGrid = (monthDate: Date) => {
    const year = monthDate.getFullYear();
    const month = monthDate.getMonth();
    const firstDayOfMonth = new Date(year, month, 1);
    const gridStart = new Date(year, month, 1 - firstDayOfMonth.getDay());
    return Array.from({ length: 42 }, (_, idx) => {
      const date = new Date(gridStart);
      date.setDate(gridStart.getDate() + idx);
      return {
        key: `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`,
        date,
        isCurrentMonth: date.getMonth() === month,
      };
    });
  };

  const dayHeaders = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const rangeOptions: Array<{
    value: "daily" | "weekly" | "monthly" | "total";
    label: string;
  }> = [
    { value: "daily", label: "Daily" },
    { value: "weekly", label: "Weekly" },
    { value: "monthly", label: "Monthly" },
    { value: "total", label: "All-time" },
  ];
  const getRangeLabel = (value: string) =>
    rangeOptions.find((option) => option.value === value)?.label ?? "Daily";

  const handleExportAuditLogs = () => {
    if (filteredAuditLogs.length === 0) {
      toast.error("No audit logs to export");
      return;
    }

    const escapeCsv = (value: unknown) =>
      `"${String(value ?? "").replace(/"/g, '""')}"`;

    const csvHeader = ["Time", "Action", "User", "Details"]
      .map(escapeCsv)
      .join(",");
    const csvRows = filteredAuditLogs.map((log) =>
      [
        formatShortDateTime(log.timestamp),
        log.action,
        log.userName || log.userId || "System",
        JSON.stringify(log.details ?? {}),
      ]
        .map(escapeCsv)
        .join(","),
    );

    const csv = [csvHeader, ...csvRows].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const rangeLabel =
      auditStartDate || auditEndDate
        ? `${auditStartDate || "start"}-to-${auditEndDate || "end"}`
        : "all";
    a.download = `audit-log-${rangeLabel}.csv`;
    a.click();
    window.URL.revokeObjectURL(url);
    toast.success("Audit log exported successfully!");
  };

  const filteredAuditLogs = auditLogs.filter((log) => {
    const query = auditFilter.trim().toLowerCase();
    const logDate = new Date(log.timestamp);
    if (Number.isNaN(logDate.getTime())) return false;
    const logDateOnly = toDateOnly(logDate);

    if (auditStartDate) {
      if (logDateOnly < auditStartDate) {
        return false;
      }
    }

    if (auditEndDate) {
      if (logDateOnly > auditEndDate) {
        return false;
      }
    }

    if (!query) return true;
    const details = JSON.stringify(log.details || {});
    return (
      log.action?.toLowerCase().includes(query) ||
      log.userName?.toLowerCase().includes(query) ||
      log.userId?.toLowerCase().includes(query) ||
      details.toLowerCase().includes(query)
    );
  });
  const auditTotal = filteredAuditLogs.length;
  const auditTotalPages = Math.max(1, Math.ceil(auditTotal / auditPageSize));
  const auditStartIndex =
    auditTotal === 0 ? 0 : (auditPage - 1) * auditPageSize + 1;
  const auditEndIndex = Math.min(auditPage * auditPageSize, auditTotal);
  const pagedAuditLogs = filteredAuditLogs.slice(
    (auditPage - 1) * auditPageSize,
    auditPage * auditPageSize,
  );
  const visitsStartIndex =
    visitsTotal === 0 ? 0 : (visitsPage - 1) * visitsPageSize + 1;
  const visitsEndIndex = Math.min(visitsPage * visitsPageSize, visitsTotal);

  useEffect(() => {
    if (auditPage > auditTotalPages) {
      setAuditPage(auditTotalPages);
      setOpenAuditDetailsId(null);
    }
  }, [auditPage, auditTotalPages]);

  const tabBtn = (tab: typeof activeTab, label: string, Icon: any) => {
    const isActive = activeTab === tab;
    return (
      <button
        key={tab}
        onClick={() => setActiveTab(tab)}
        className={`px-5 py-3 border-b-2 transition-colors whitespace-nowrap flex items-center gap-2 font-semibold ${
          isActive
            ? "border-[#CC9333] text-[#1D326D]"
            : "border-transparent text-[#6A7388] hover:text-[#1D326D]"
        }`}
      >
        <Icon className="w-4 h-4" />
        {label}
      </button>
    );
  };

  const formatShortDateTime = (value: string | null) => {
    if (!value) return "N/A";
    const date = new Date(value);
    return `${date.toLocaleDateString(undefined, {
      month: "long",
      day: "numeric",
      year: "numeric",
    })} ${date.toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit",
    })}`;
  };

  const formatAuditTimestamp = (value: string | null) => {
    if (!value) return "N/A";
    const date = new Date(value);
    return `${date.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    })} ${date.toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit",
      second: "2-digit",
    })}`;
  };

  const formatShortTime = (value: string | null) => {
    if (!value) return "N/A";
    return new Date(value).toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit",
    });
  };

  const getAuditDetailValue = (
    details: Record<string, unknown> | null,
    keys: string[],
  ) => {
    if (!details || typeof details !== "object") return "";
    for (const key of keys) {
      const value = details[key];
      if (typeof value === "string" && value.trim()) {
        return value.trim();
      }
      if (typeof value === "number" || typeof value === "boolean") {
        return String(value);
      }
    }
    return "";
  };

  const formatAuditAction = (action: string) =>
    action
      .replace(/[_-]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .replace(/\b\w/g, (char) => char.toUpperCase());

  const formatActorLabel = (value: string) =>
    value
      .replace(/[_-]+/g, " ")
      .trim()
      .replace(/\b\w/g, (char) => char.toUpperCase());

  const getAuditRole = (log: AuditLog) => {
    const role =
      getAuditDetailValue(log.details, ["actorRole", "role", "userRole"]) ||
      "System";
    return formatActorLabel(role);
  };

  const getAuditActorRawRole = (log: AuditLog) =>
    getAuditDetailValue(log.details, ["actorRole", "role", "userRole"])
      .trim()
      .toLowerCase();

  const getAuditActorName = (log: AuditLog) =>
    getAuditDetailValue(log.details, [
      "actorName",
      "visitorName",
      "frontDeskOfficerName",
    ]) ||
    log.userName ||
    log.userId ||
    "System";

  const getAuditRecordId = (log: AuditLog) =>
    getAuditDetailValue(log.details, ["recordId", "visitId", "targetId"]) ||
    log.id;

  const getAuditStatus = (log: AuditLog) => {
    const detailsStatus = getAuditDetailValue(log.details, [
      "status",
      "result",
      "outcome",
    ]).toLowerCase();
    if (["success", "succeeded", "completed", "ok"].includes(detailsStatus)) {
      return "Success";
    }
    if (["failed", "failure", "error", "denied"].includes(detailsStatus)) {
      return "Failed";
    }

    const action = log.action.toLowerCase();
    if (action.includes("fail") || action.includes("error")) {
      return "Failed";
    }
    return "Success";
  };

  const formatAuditDetailText = (value: unknown): string => {
    if (value === null || value === undefined) return "N/A";
    if (typeof value === "string") return value.trim() || "N/A";
    if (typeof value === "number" || typeof value === "boolean") {
      return String(value);
    }
    if (Array.isArray(value)) {
      const normalized: string[] = value
        .map((item) => formatAuditDetailText(item))
        .filter((item) => item !== "N/A");
      return normalized.length > 0 ? normalized.join(", ") : "N/A";
    }
    if (typeof value === "object") {
      const entries: string[] = Object.entries(value as Record<string, unknown>)
        .slice(0, 4)
        .map(([key, item]) => `${key}: ${formatAuditDetailText(item)}`)
        .filter((entry) => !entry.endsWith(": N/A"));
      return entries.length > 0 ? entries.join(" | ") : "N/A";
    }
    return "N/A";
  };

  const getAuditDetailFromKeys = (
    details: Record<string, unknown> | null,
    keys: string[],
  ): string => {
    if (!details || typeof details !== "object") return "N/A";
    for (const key of keys) {
      if (!(key in details)) continue;
      const formatted = formatAuditDetailText(details[key]);
      if (formatted !== "N/A") return formatted;
    }
    return "N/A";
  };

  return (
    <div className="min-h-screen bg-[#ECEFF3]">
      <Toaster position="top-right" richColors />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {/* Header */}
        <div className="bg-[#F6F8FB] border border-[#D9DEE8] rounded-2xl shadow-sm overflow-hidden mb-8">
          <div className="px-4 sm:px-6 py-4 flex items-center justify-between">
            <img src={logo} alt="FMDQ" className="h-10 w-auto" />
            <div className="w-10 h-10 rounded-lg bg-[#1D326D]/10 flex items-center justify-center">
              <Settings className="w-5 h-5 text-[#1D326D]" />
            </div>
          </div>
          <div className="px-4 sm:px-6 py-3 bg-white border-t border-[#E3E7EF]">
            <div>
              <h1 className="text-[#1D326D] text-2xl font-semibold">
                Admin Panel
              </h1>
              <p className="text-[#6A7388] mt-1">
                Visit activity and reporting
              </p>
            </div>
          </div>
        </div>

        {/* Main Card */}
        <div className="bg-white rounded-2xl shadow-sm border border-[#DDE3EE] overflow-hidden">
          {/* Tabs */}
          <div className="bg-[#F8FAFD] border-b border-[#E3E7EF]">
            <div className="flex overflow-x-auto">
              {tabBtn("visits", "Visits", ClipboardList)}
              {tabBtn("reports", "Reports", FileText)}
              {tabBtn("audit", "Audit Log", List)}
            </div>
          </div>

          {/* Visits Tab */}
          {activeTab === "visits" && (
            <div className="p-4 sm:p-6">
              <div className="mb-6 rounded-xl border border-[#DFE6F1] bg-white shadow-sm p-5 sm:p-6">
                <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                  <div>
                    <h2 className="text-[#1D326D] text-xl">Visits</h2>
                    <p className="text-sm text-[#6A7388] mt-1">
                      Monitor and filter visitor records
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Popover
                      open={isVisitsRangeOpen}
                      onOpenChange={setIsVisitsRangeOpen}
                    >
                      <PopoverTrigger asChild>
                        <button
                          type="button"
                          className="h-11 px-4 rounded-lg border border-[#D9E0EC] bg-white text-[#1F2D4E] hover:border-[#BFCBE0] focus:outline-none focus:ring-2 focus:ring-[#1D326D]/20 focus:border-[#1D326D]/35 transition-colors duration-200 inline-flex items-center gap-3 min-w-[170px] justify-between"
                        >
                          <span>{getRangeLabel(analyticsRange)}</span>
                          <ChevronDown className="w-4 h-4 text-[#7A859B]" />
                        </button>
                      </PopoverTrigger>
                      <PopoverContent
                        align="end"
                        className="w-[210px] p-1.5 bg-white border border-[#DCE3EF] shadow-lg"
                      >
                        <div className="space-y-1">
                          {rangeOptions.map((option) => {
                            const selected = analyticsRange === option.value;
                            return (
                              <button
                                key={`analytics-range-${option.value}`}
                                type="button"
                                onClick={() => {
                                  setAnalyticsRange(
                                    option.value as AnalyticsRange,
                                  );
                                  setIsVisitsRangeOpen(false);
                                }}
                                className={`w-full h-10 px-3 rounded-md text-left transition-colors ${
                                  selected
                                    ? "bg-[#1D326D] text-white"
                                    : "text-[#1F2D4E] hover:bg-[#EEF3FB]"
                                }`}
                              >
                                {option.label}
                              </button>
                            );
                          })}
                        </div>
                      </PopoverContent>
                    </Popover>
                  </div>
                </div>

                <div className="mt-5 grid grid-cols-1 md:grid-cols-[minmax(0,300px)_minmax(0,300px)_auto] gap-4 md:justify-start">
                  <div>
                    <label className="block text-gray-700 mb-2">Status</label>
                    <Popover
                      open={isStatusFilterOpen}
                      onOpenChange={setIsStatusFilterOpen}
                    >
                      <PopoverTrigger asChild>
                        <button
                          type="button"
                          className="w-full h-11 px-4 rounded-lg border border-[#D9E0EC] bg-white text-[#1F2D4E] hover:border-[#BFCBE0] focus:outline-none focus:ring-2 focus:ring-[#1D326D]/20 focus:border-[#1D326D]/35 transition-colors duration-200 inline-flex items-center justify-between"
                        >
                          <span>{statusFilter || "All"}</span>
                          <ChevronDown className="w-4 h-4 text-[#7A859B]" />
                        </button>
                      </PopoverTrigger>
                      <PopoverContent
                        align="start"
                        className="w-[240px] p-1.5 bg-white border border-[#DCE3EF] shadow-lg"
                      >
                        <div className="space-y-1">
                          {[
                            "All",
                            "Pending Approval",
                            "Approved",
                            "Checked-In",
                            "Completed",
                            "Rejected",
                          ].map((label) => {
                            const value = label === "All" ? "" : label;
                            const selected = statusFilter === value;
                            return (
                              <button
                                key={`status-${label}`}
                                type="button"
                                onClick={() => {
                                  setStatusFilter(value);
                                  setIsStatusFilterOpen(false);
                                }}
                                className={`w-full h-10 px-3 rounded-md text-left transition-colors ${
                                  selected
                                    ? "bg-[#1D326D] text-white"
                                    : "text-[#1F2D4E] hover:bg-[#EEF3FB]"
                                }`}
                              >
                                {label}
                              </button>
                            );
                          })}
                        </div>
                      </PopoverContent>
                    </Popover>
                  </div>
                  <div>
                    <label className="block text-gray-700 mb-2">
                      Visitor Name
                    </label>
                    <div className="relative">
                      <Search className="w-4 h-4 text-[#7A859B] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={nameFilter}
                        onChange={(e) => setNameFilter(e.target.value)}
                        placeholder="Search by name"
                        className="w-full md:max-w-[300px] h-11 pl-11 pr-4 rounded-lg border border-[#D9E0EC] bg-[#FBFCFE] text-[#1F2D4E] placeholder:text-[#8A94A8] focus:outline-none focus:ring-2 focus:ring-[#1D326D]/20 focus:border-[#1D326D]/35 transition-colors duration-200"
                      />
                    </div>
                  </div>
                  <div className="flex items-end">
                    <button
                      onClick={() => {
                        setStatusFilter("");
                        setNameFilter("");
                        setHostFilter("");
                        setVisitTypeFilter("");
                      }}
                      className="h-11 px-4 rounded-lg border border-[#D9E0EC] bg-[#F6F8FB] text-[#4B5873] hover:bg-[#EEF2F8] transition-colors duration-200 w-full md:w-auto"
                    >
                      Clear Filters
                    </button>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-1 md:grid-cols-[minmax(0,300px)_minmax(0,300px)] gap-4 md:justify-start">
                  <div>
                    <label className="block text-gray-700 mb-2">
                      Host Staff
                    </label>
                    <div className="relative">
                      <Search className="w-4 h-4 text-[#7A859B] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={hostFilter}
                        onChange={(e) => setHostFilter(e.target.value)}
                        placeholder="Search by host"
                        className="w-full md:max-w-[300px] h-11 pl-11 pr-4 rounded-lg border border-[#D9E0EC] bg-[#FBFCFE] text-[#1F2D4E] placeholder:text-[#8A94A8] focus:outline-none focus:ring-2 focus:ring-[#1D326D]/20 focus:border-[#1D326D]/35 transition-colors duration-200"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-gray-700 mb-2">
                      Visit Type
                    </label>
                    <div className="relative">
                      <Search className="w-4 h-4 text-[#7A859B] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={visitTypeFilter}
                        onChange={(e) => setVisitTypeFilter(e.target.value)}
                        placeholder="Search by visit type"
                        className="w-full md:max-w-[300px] h-11 pl-11 pr-4 rounded-lg border border-[#D9E0EC] bg-[#FBFCFE] text-[#1F2D4E] placeholder:text-[#8A94A8] focus:outline-none focus:ring-2 focus:ring-[#1D326D]/20 focus:border-[#1D326D]/35 transition-colors duration-200"
                      />
                    </div>
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-4 mb-6">
                {analyticsCards.map((card) => {
                  const Icon = card.icon;
                  return (
                    <div
                      key={card.label}
                      className={`bg-gradient-to-br ${card.tone} border rounded-xl p-4 shadow-sm hover:shadow-md transition-shadow`}
                    >
                      <div className="flex items-start justify-between">
                        <p className="text-sm text-[#5C667A]">{card.label}</p>
                        <div className="w-8 h-8 rounded-lg bg-white/80 border border-white flex items-center justify-center">
                          <Icon className="w-4 h-4 text-[#1D326D]" />
                        </div>
                      </div>
                      <p
                        className={`text-2xl mt-2 font-semibold ${card.valueTone}`}
                      >
                        {card.value}
                      </p>
                      <div className="mt-3 h-1.5 rounded-full bg-white/90 border border-white overflow-hidden">
                        <div
                          className={`h-full ${card.progressTone}`}
                          style={{ width: `${card.percent}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {loading ? (
                <div className="text-center py-10">
                  <Loader2 className="w-6 h-6 animate-spin text-[#1D326D] mx-auto" />
                </div>
              ) : visits.length === 0 ? (
                <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 sm:p-6 text-gray-600">
                  No visits found yet.
                </div>
              ) : (
                <div className="border border-[#E3E7EF] rounded-2xl bg-[#F8FAFD] p-3 overflow-hidden">
                  <table className="w-full table-fixed text-sm">
                    <thead>
                      <tr>
                        <th className="w-[11%] px-2 py-2.5 text-left text-white bg-[#1E3775] text-[11px] font-semibold uppercase tracking-wide rounded-l-xl">
                          Visitor
                        </th>
                        <th className="w-[11%] px-2 py-2.5 text-left text-white bg-[#1E3775] text-[11px] font-semibold uppercase tracking-wide">
                          Phone
                        </th>
                        <th className="w-[12%] px-2 py-2.5 text-left text-white bg-[#1E3775] text-[11px] font-semibold uppercase tracking-wide">
                          Visit Type
                        </th>
                        <th className="w-[10%] px-2 py-2.5 text-left text-white bg-[#1E3775] text-[11px] font-semibold uppercase tracking-wide">
                          Host
                        </th>
                        <th className="w-[11%] px-2 py-2.5 text-center text-white bg-[#1E3775] text-[11px] font-semibold uppercase tracking-wide">
                          Status
                        </th>
                        <th className="w-[12%] px-2 py-2.5 text-left text-white bg-[#1E3775] text-[11px] font-semibold uppercase tracking-wide">
                          Created
                        </th>
                        <th className="w-[9%] px-2 py-2.5 text-left text-white bg-[#1E3775] text-[11px] font-semibold uppercase tracking-wide whitespace-nowrap">
                          Check In
                        </th>
                        <th className="w-[9%] px-2 py-2.5 text-left text-white bg-[#1E3775] text-[11px] font-semibold uppercase tracking-wide whitespace-nowrap">
                          Check Out
                        </th>
                        <th className="w-[15%] px-2 py-2.5 text-left text-white bg-[#1E3775] text-[11px] font-semibold uppercase tracking-wide rounded-r-xl">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {visits.map((visit) => {
                        const visitorName = visit.visitor_name || "N/A";
                        const phone = visit.phone_number || "N/A";
                        const visitType = visit.visit_type || "N/A";
                        const host = visit.host_staff || "N/A";
                        const checkIn = visit.check_in_time || "";
                        const checkOut = visit.check_out_time || "";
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
                              {visitorName}
                            </td>
                            <td className="px-2 py-3 text-[#52607A] break-words">
                              {phone}
                            </td>
                            <td className="px-2 py-3 text-[#52607A] break-words">
                              {visitType}
                            </td>
                            <td className="px-2 py-3 text-[#52607A] break-words">
                              {host}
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
                              {formatShortDateTime(checkIn)}
                            </td>
                            <td className="px-2 py-3 text-[#52607A] whitespace-nowrap">
                              {formatShortTime(checkIn)}
                            </td>
                            <td className="px-2 py-3 text-[#52607A] whitespace-nowrap">
                              {formatShortTime(checkOut)}
                            </td>
                            <td className="px-2 py-3 text-[#52607A]">
                              {visit.status === "Pending Approval" ? (
                                <div className="grid grid-cols-2 gap-1.5 w-full">
                                  <button
                                    onClick={() =>
                                      setConfirmAction({
                                        id: visit.id,
                                        type: "approve",
                                        name: visitorName,
                                      })
                                    }
                                    className="h-9 w-full px-2 bg-[#1D326D] text-white text-sm rounded-full hover:bg-[#14285b] transition-colors shadow-sm"
                                  >
                                    Approve
                                  </button>
                                  <button
                                    onClick={() =>
                                      setConfirmAction({
                                        id: visit.id,
                                        type: "reject",
                                        name: visitorName,
                                      })
                                    }
                                    className="h-9 w-full px-2 bg-[#C32921] text-white text-sm rounded-full hover:bg-[#A51F19] transition-colors shadow-sm"
                                  >
                                    Reject
                                  </button>
                                </div>
                              ) : visit.status === "Checked-In" ? (
                                <button
                                  onClick={() =>
                                    setConfirmAction({
                                      id: visit.id,
                                      type: "checkout",
                                      name: visitorName,
                                    })
                                  }
                                  className="w-full h-9 px-3 bg-[#1D326D] text-white text-sm rounded-full hover:bg-[#14285b] transition-colors shadow-sm"
                                >
                                  Check Out
                                </button>
                              ) : !visit.check_out_time &&
                                visit.check_in_time &&
                                Date.now() -
                                  new Date(visit.check_in_time).getTime() >
                                  8 * 60 * 60 * 1000 ? (
                                <button
                                  onClick={() =>
                                    setConfirmAction({
                                      id: visit.id,
                                      type: "checkout",
                                      name: visitorName,
                                    })
                                  }
                                  className="w-full h-9 px-3 bg-[#9a3412] text-white text-sm rounded-full hover:bg-[#7a2a0f] transition-colors shadow-sm"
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
                  <div className="mt-4 px-1 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <p className="text-sm text-[#5C667A]">
                      Showing {visitsStartIndex}-{visitsEndIndex} of{" "}
                      {visitsTotal}
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setVisitsPage((prev) => Math.max(1, prev - 1))
                        }
                        disabled={visitsPage <= 1}
                        className="h-9 px-3 rounded-lg border border-[#D9E0EC] bg-white text-[#1F2D4E] disabled:opacity-50 disabled:cursor-not-allowed hover:bg-[#F5F8FF]"
                      >
                        Previous
                      </button>
                      <span className="text-sm text-[#4B5873] min-w-[96px] text-center">
                        Page {visitsPage} of {Math.max(1, visitsTotalPages)}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setVisitsPage((prev) =>
                            Math.min(Math.max(1, visitsTotalPages), prev + 1),
                          )
                        }
                        disabled={visitsPage >= visitsTotalPages}
                        className="h-9 px-3 rounded-lg border border-[#D9E0EC] bg-white text-[#1F2D4E] disabled:opacity-50 disabled:cursor-not-allowed hover:bg-[#F5F8FF]"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Reports Tab */}
          {activeTab === "reports" && (
            <div className="p-4 sm:p-6">
              <div className="mb-6 rounded-xl border border-[#DFE6F1] bg-white shadow-sm p-5 sm:p-6">
                <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                  <div>
                    <h2 className="text-[#1D326D] text-xl">Reports</h2>
                    <p className="text-sm text-[#6A7388] mt-1">
                      Analytics by selected time range
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={handleExportData}
                      className="h-11 px-4 inline-flex items-center gap-2 bg-[#1D326D] text-white rounded-lg hover:bg-[#14285b] active:scale-[0.99] transition-all duration-200"
                    >
                      <Download className="w-4 h-4" />
                      Export Visit Log
                    </button>
                    <Popover
                      open={isReportRangeOpen}
                      onOpenChange={setIsReportRangeOpen}
                    >
                      <PopoverTrigger asChild>
                        <button
                          type="button"
                          className="h-11 px-4 rounded-lg border border-[#D9E0EC] bg-white text-[#1F2D4E] hover:border-[#BFCBE0] focus:outline-none focus:ring-2 focus:ring-[#1D326D]/20 focus:border-[#1D326D]/35 transition-colors duration-200 inline-flex items-center gap-3 min-w-[170px] justify-between"
                        >
                          <span>{getRangeLabel(reportRange)}</span>
                          <ChevronDown className="w-4 h-4 text-[#7A859B]" />
                        </button>
                      </PopoverTrigger>
                      <PopoverContent
                        align="end"
                        className="w-[210px] p-1.5 bg-white border border-[#DCE3EF] shadow-lg"
                      >
                        <div className="space-y-1">
                          {rangeOptions.map((option) => {
                            const selected = reportRange === option.value;
                            return (
                              <button
                                key={`report-range-${option.value}`}
                                type="button"
                                onClick={() => {
                                  setReportRange(option.value as ReportRange);
                                  setReportStartDate("");
                                  setReportEndDate("");
                                  setReportStartMonth(new Date());
                                  setReportEndMonth(new Date());
                                  setIsReportRangeOpen(false);
                                }}
                                className={`w-full h-10 px-3 rounded-md text-left transition-colors ${
                                  selected
                                    ? "bg-[#1D326D] text-white"
                                    : "text-[#1F2D4E] hover:bg-[#EEF3FB]"
                                }`}
                              >
                                {option.label}
                              </button>
                            );
                          })}
                        </div>
                      </PopoverContent>
                    </Popover>
                  </div>
                </div>
                <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-gray-700 mb-2">
                      Start Date
                    </label>
                    <Popover
                      open={isReportStartCalendarOpen}
                      onOpenChange={setIsReportStartCalendarOpen}
                    >
                      <PopoverTrigger asChild>
                        <button
                          type="button"
                          className="w-full h-11 px-4 rounded-lg border border-[#D9E0EC] bg-white text-[#1F2D4E] hover:border-[#BFCBE0] focus:outline-none focus:ring-2 focus:ring-[#1D326D]/20 focus:border-[#1D326D]/35 transition-colors duration-200 inline-flex items-center justify-between"
                        >
                          <span
                            className={reportStartDate ? "" : "text-[#8A94A8]"}
                          >
                            {formatDateLabel(reportStartDate)}
                          </span>
                          <Calendar className="w-4 h-4 text-[#7A859B]" />
                        </button>
                      </PopoverTrigger>
                      <PopoverContent
                        align="start"
                        className="w-[300px] p-3 bg-white border border-[#DCE3EF] shadow-lg"
                      >
                        <div className="flex items-center justify-between mb-2">
                          <button
                            type="button"
                            onClick={() =>
                              setReportStartMonth(
                                new Date(
                                  reportStartMonth.getFullYear(),
                                  reportStartMonth.getMonth() - 1,
                                  1,
                                ),
                              )
                            }
                            className="h-8 w-8 rounded-md border border-[#DCE3EF] hover:bg-[#F4F7FC] transition-colors"
                          >
                            <ChevronLeft className="w-4 h-4 mx-auto text-[#44516A]" />
                          </button>
                          <p className="text-sm text-[#1D326D] font-semibold">
                            {reportStartMonth.toLocaleDateString(undefined, {
                              month: "long",
                              year: "numeric",
                            })}
                          </p>
                          <button
                            type="button"
                            onClick={() =>
                              setReportStartMonth(
                                new Date(
                                  reportStartMonth.getFullYear(),
                                  reportStartMonth.getMonth() + 1,
                                  1,
                                ),
                              )
                            }
                            className="h-8 w-8 rounded-md border border-[#DCE3EF] hover:bg-[#F4F7FC] transition-colors"
                          >
                            <ChevronRight className="w-4 h-4 mx-auto text-[#44516A]" />
                          </button>
                        </div>
                        <div className="grid grid-cols-7 gap-1 bg-white">
                          {dayHeaders.map((day) => (
                            <div
                              key={`report-start-${day}`}
                              className="text-[11px] text-[#75819A] text-center py-1"
                            >
                              {day}
                            </div>
                          ))}
                          {buildMonthGrid(reportStartMonth).map((cell) => {
                            const value = toDateOnly(cell.date);
                            const selected = reportStartDate === value;
                            return (
                              <button
                                key={`report-start-${cell.key}`}
                                type="button"
                                onClick={() => {
                                  setReportStartDate(value);
                                  setReportStartMonth(
                                    new Date(
                                      cell.date.getFullYear(),
                                      cell.date.getMonth(),
                                      1,
                                    ),
                                  );
                                  setIsReportStartCalendarOpen(false);
                                }}
                                className={`h-8 rounded-md text-sm transition-colors ${
                                  selected
                                    ? "bg-[#1D326D] text-white"
                                    : cell.isCurrentMonth
                                      ? "text-[#24314C] hover:bg-[#EEF3FB]"
                                      : "text-[#A1ABBF] hover:bg-[#F5F7FB]"
                                }`}
                              >
                                {cell.date.getDate()}
                              </button>
                            );
                          })}
                        </div>
                      </PopoverContent>
                    </Popover>
                  </div>
                  <div>
                    <label className="block text-gray-700 mb-2">End Date</label>
                    <Popover
                      open={isReportEndCalendarOpen}
                      onOpenChange={setIsReportEndCalendarOpen}
                    >
                      <PopoverTrigger asChild>
                        <button
                          type="button"
                          className="w-full h-11 px-4 rounded-lg border border-[#D9E0EC] bg-white text-[#1F2D4E] hover:border-[#BFCBE0] focus:outline-none focus:ring-2 focus:ring-[#1D326D]/20 focus:border-[#1D326D]/35 transition-colors duration-200 inline-flex items-center justify-between"
                        >
                          <span
                            className={reportEndDate ? "" : "text-[#8A94A8]"}
                          >
                            {formatDateLabel(reportEndDate)}
                          </span>
                          <Calendar className="w-4 h-4 text-[#7A859B]" />
                        </button>
                      </PopoverTrigger>
                      <PopoverContent
                        align="start"
                        className="w-[300px] p-3 bg-white border border-[#DCE3EF] shadow-lg"
                      >
                        <div className="flex items-center justify-between mb-2">
                          <button
                            type="button"
                            onClick={() =>
                              setReportEndMonth(
                                new Date(
                                  reportEndMonth.getFullYear(),
                                  reportEndMonth.getMonth() - 1,
                                  1,
                                ),
                              )
                            }
                            className="h-8 w-8 rounded-md border border-[#DCE3EF] hover:bg-[#F4F7FC] transition-colors"
                          >
                            <ChevronLeft className="w-4 h-4 mx-auto text-[#44516A]" />
                          </button>
                          <p className="text-sm text-[#1D326D] font-semibold">
                            {reportEndMonth.toLocaleDateString(undefined, {
                              month: "long",
                              year: "numeric",
                            })}
                          </p>
                          <button
                            type="button"
                            onClick={() =>
                              setReportEndMonth(
                                new Date(
                                  reportEndMonth.getFullYear(),
                                  reportEndMonth.getMonth() + 1,
                                  1,
                                ),
                              )
                            }
                            className="h-8 w-8 rounded-md border border-[#DCE3EF] hover:bg-[#F4F7FC] transition-colors"
                          >
                            <ChevronRight className="w-4 h-4 mx-auto text-[#44516A]" />
                          </button>
                        </div>
                        <div className="grid grid-cols-7 gap-1 bg-white">
                          {dayHeaders.map((day) => (
                            <div
                              key={`report-end-${day}`}
                              className="text-[11px] text-[#75819A] text-center py-1"
                            >
                              {day}
                            </div>
                          ))}
                          {buildMonthGrid(reportEndMonth).map((cell) => {
                            const value = toDateOnly(cell.date);
                            const selected = reportEndDate === value;
                            return (
                              <button
                                key={`report-end-${cell.key}`}
                                type="button"
                                onClick={() => {
                                  setReportEndDate(value);
                                  setReportEndMonth(
                                    new Date(
                                      cell.date.getFullYear(),
                                      cell.date.getMonth(),
                                      1,
                                    ),
                                  );
                                  setIsReportEndCalendarOpen(false);
                                }}
                                className={`h-8 rounded-md text-sm transition-colors ${
                                  selected
                                    ? "bg-[#1D326D] text-white"
                                    : cell.isCurrentMonth
                                      ? "text-[#24314C] hover:bg-[#EEF3FB]"
                                      : "text-[#A1ABBF] hover:bg-[#F5F7FB]"
                                }`}
                              >
                                {cell.date.getDate()}
                              </button>
                            );
                          })}
                        </div>
                      </PopoverContent>
                    </Popover>
                  </div>
                  <div className="flex items-end">
                    <button
                      onClick={() => {
                        setReportStartDate("");
                        setReportEndDate("");
                        setReportStartMonth(new Date());
                        setReportEndMonth(new Date());
                      }}
                      className="h-11 px-4 rounded-lg border border-[#D9E0EC] bg-[#F6F8FB] text-[#4B5873] hover:bg-[#EEF2F8] transition-colors duration-200 w-full md:w-auto"
                    >
                      Clear Dates
                    </button>
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <div className="border border-[#DDE4EF] bg-gradient-to-br from-[#FAFCFF] to-white rounded-xl p-4 sm:p-6 shadow-sm">
                  <h3 className="text-[#1D326D] mb-4">
                    Visitor Summary (
                    {reportRange === "total" ? "All-time" : reportRange})
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
                    {reportSummaryCards.map((card) => (
                      <div
                        key={card.label}
                        className="bg-white border border-[#E2E8F3] rounded-xl p-4 shadow-sm"
                      >
                        <p className="text-sm text-[#6A7388]">{card.label}</p>
                        <p
                          className={`text-2xl mt-1 font-semibold ${card.tone}`}
                        >
                          {card.value}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                  <div className="border border-[#DDE4EF] bg-gradient-to-br from-white to-[#F8FAFD] rounded-xl p-4 sm:p-6 shadow-sm">
                    <h3 className="text-[#1D326D] mb-4">Status Composition</h3>
                    <div className="flex items-center gap-5">
                      <div
                        className="relative w-28 h-28 rounded-full shrink-0"
                        style={{ background: statusGradient }}
                        aria-label="Status composition chart"
                      >
                        <div className="absolute inset-4 rounded-full bg-white border border-[#E3EAF5] flex items-center justify-center">
                          <span className="text-sm font-semibold text-[#1D326D]">
                            {reportSummary.totals.total}
                          </span>
                        </div>
                      </div>
                      <div className="space-y-2 w-full">
                        {statusSegments.map((segment) => (
                          <div
                            key={segment.label}
                            className="flex items-center justify-between text-sm"
                          >
                            <span className="inline-flex items-center gap-2 text-[#4F5D78]">
                              <span
                                className={`w-2.5 h-2.5 rounded-full ${segment.bg}`}
                                style={{ backgroundColor: segment.color }}
                              />
                              {segment.label}
                            </span>
                            <span className="font-semibold text-[#1D326D]">
                              {segment.value}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="lg:col-span-2 border border-[#DDE4EF] bg-gradient-to-br from-white to-[#F8FAFD] rounded-xl p-4 sm:p-6 shadow-sm">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="text-[#1D326D]">Peak Hours (24-Hour)</h3>
                        <p className="text-sm text-[#6A7388] mt-1">
                          Graphical check-in distribution across the day
                        </p>
                      </div>
                      <p className="text-sm text-[#4F5D78]">
                        Busiest:{" "}
                        <span className="font-semibold text-[#1D326D]">
                          {busiestWindow
                            ? `${String(busiestWindow.hour).padStart(2, "0")}:00`
                            : "N/A"}
                        </span>
                      </p>
                    </div>

                    <div className="mt-4">
                      <div className="h-32 flex items-end gap-1.5">
                        {hourlyBuckets.map((bucket) => {
                          const height =
                            bucket.count === 0
                              ? 0
                              : Math.max(
                                  8,
                                  Math.round(
                                    (bucket.count / maxHourlyBucketCount) * 100,
                                  ),
                                );
                          const isBusiest =
                            busiestWindow && bucket.hour === busiestWindow.hour;
                          return (
                            <div
                              key={bucket.hour}
                              className="h-full flex-1 min-w-[8px] flex flex-col items-center justify-end"
                              title={`${String(bucket.hour).padStart(2, "0")}:00 - ${bucket.count} visit${bucket.count === 1 ? "" : "s"}`}
                            >
                              <div
                                className={`w-full rounded-t-md transition-all ${
                                  isBusiest
                                    ? "bg-gradient-to-t from-[#CC9333] to-[#E7B45F]"
                                    : "bg-gradient-to-t from-[#1D326D] to-[#3B5EA8]"
                                }`}
                                style={{ height: `${height}%` }}
                              />
                            </div>
                          );
                        })}
                      </div>
                      <div className="mt-2 flex items-center justify-between text-[11px] text-[#6A7388]">
                        <span>00:00</span>
                        <span>06:00</span>
                        <span>12:00</span>
                        <span>18:00</span>
                        <span>23:00</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="border border-[#DDE4EF] bg-gradient-to-br from-white to-[#F8FAFD] rounded-xl p-4 sm:p-6 shadow-sm">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-[#1D326D]">
                        Monthly Visits Comparison (12-Month)
                      </h3>
                      <p className="text-sm text-[#6A7388] mt-1">
                        Monthly visit count trend and month-on-month change
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm text-[#6A7388]">Current month</p>
                      <p className="text-2xl text-[#1D326D] font-semibold">
                        {currentMonthPoint?.count ?? 0}
                      </p>
                      <p
                        className={`mt-1 inline-flex items-center gap-1 text-sm ${
                          monthlyDelta > 0
                            ? "text-[#206C3A]"
                            : monthlyDelta < 0
                              ? "text-[#B42318]"
                              : "text-[#6A7388]"
                        }`}
                      >
                        {monthlyDelta > 0 ? (
                          <ArrowUp className="w-4 h-4" />
                        ) : monthlyDelta < 0 ? (
                          <ArrowDown className="w-4 h-4" />
                        ) : null}
                        {monthlyDelta > 0 ? "+" : ""}
                        {monthlyDelta} ({monthlyDeltaPercent}%)
                      </p>
                    </div>
                  </div>

                  {monthlyTrend.length === 0 ? (
                    <p className="mt-4 text-gray-600">No monthly data yet.</p>
                  ) : (
                    <div className="mt-4">
                      <div className="h-36 flex items-end gap-2">
                        {monthlyTrend.map((point) => {
                          const height =
                            point.count === 0
                              ? 4
                              : Math.max(
                                  8,
                                  Math.round(
                                    (point.count / maxMonthlyTrendCount) * 100,
                                  ),
                                );
                          const isCurrentMonth = point === currentMonthPoint;
                          return (
                            <div
                              key={point.month}
                              className="h-full flex-1 min-w-[10px] flex flex-col items-center justify-end"
                              title={`${formatMonthKeyLabel(point.month)}: ${point.count} visit${point.count === 1 ? "" : "s"}`}
                            >
                              <div
                                className={`w-full rounded-t-md ${
                                  isCurrentMonth
                                    ? "bg-gradient-to-t from-[#CC9333] to-[#E7B45F]"
                                    : "bg-gradient-to-t from-[#1D326D] to-[#3B5EA8]"
                                }`}
                                style={{ height: `${height}%` }}
                              />
                            </div>
                          );
                        })}
                      </div>
                      <div className="mt-2 flex items-center justify-between text-[11px] text-[#6A7388]">
                        <span>
                          {monthlyTrend[0]
                            ? formatMonthKeyLabel(monthlyTrend[0].month)
                            : ""}
                        </span>
                        <span>
                          {monthlyTrend[
                            Math.floor((monthlyTrend.length - 1) / 2)
                          ]
                            ? formatMonthKeyLabel(
                                monthlyTrend[
                                  Math.floor((monthlyTrend.length - 1) / 2)
                                ].month,
                              )
                            : ""}
                        </span>
                        <span>
                          {currentMonthPoint
                            ? formatMonthKeyLabel(currentMonthPoint.month)
                            : ""}
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                  <div className="border border-[#DDE4EF] bg-gradient-to-br from-white to-[#F8FAFD] rounded-xl p-4 sm:p-6 shadow-sm">
                    <h3 className="text-[#1D326D] mb-4">
                      Visit Type Analytics
                    </h3>
                    {reportSummary.visitTypes.length === 0 ? (
                      <p className="text-gray-600">No visits recorded yet.</p>
                    ) : (
                      <div className="space-y-3">
                        {reportSummary.visitTypes.map((item) => (
                          <div key={item.type} className="space-y-1.5">
                            <div className="flex items-center justify-between gap-3">
                              <span className="text-[#364153]">
                                {item.type}
                              </span>
                              <span className="text-[#1D326D] font-semibold">
                                {item.count}
                              </span>
                            </div>
                            <div className="h-2 rounded-full bg-[#E7EDF6] overflow-hidden">
                              <div
                                className="h-full bg-gradient-to-r from-[#2B8FEA] to-[#1D326D]"
                                style={{
                                  width: `${Math.round((item.count / maxVisitTypeCount) * 100)}%`,
                                }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="border border-[#DDE4EF] bg-gradient-to-br from-white to-[#F8FAFD] rounded-xl p-4 sm:p-6 shadow-sm">
                    <h3 className="text-[#1D326D] mb-2">
                      Average Visit Duration
                    </h3>
                    <p className="text-gray-600 mb-4">
                      Based on check-in to check-out times
                    </p>
                    <div className="text-3xl text-[#1D326D] font-semibold">
                      {reportSummary.avgDuration} min
                    </div>
                    <p className="mt-2 text-sm text-[#55637D]">
                      {durationNarrative}
                      {reportSummary.avgDuration > 0
                        ? ` (${avgDurationHours}h ${avgDurationMinutes}m)`
                        : ""}
                    </p>
                    <div className="mt-4 space-y-2">
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-[#6A7388]">Completion Rate</span>
                        <span className="text-[#1D326D] font-semibold">
                          {completionRate}%
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[#E7EDF6] overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-[#2C761A] to-[#1D8A4E]"
                          style={{ width: `${completionRate}%` }}
                        />
                      </div>
                    </div>
                    <div className="mt-4 rounded-xl border border-[#E2E8F3] bg-white p-3 text-sm text-[#4E5B73]">
                      <p>
                        Top visit type:{" "}
                        <span className="font-semibold text-[#1D326D]">
                          {topVisitType ? topVisitType.type : "N/A"}
                        </span>
                      </p>
                      <p className="mt-1">
                        Busiest hour:{" "}
                        <span className="font-semibold text-[#1D326D]">
                          {topPeakHour
                            ? `${String(topPeakHour.hour).padStart(2, "0")}:00`
                            : "N/A"}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="border border-[#DDE4EF] bg-gradient-to-br from-white to-[#F8FAFD] rounded-xl p-4 sm:p-6 shadow-sm">
                    <h3 className="text-[#1D326D] mb-1">
                      Visit Trend (Last 30 Days)
                    </h3>
                    <p className="text-sm text-[#6A7388] mb-4">
                      Daily check-in volume for the past 30 days
                    </p>
                    {trendLoading ? (
                      <p className="text-gray-600">Loading trend...</p>
                    ) : last30DayTrend.length === 0 ? (
                      <p className="text-gray-600">No data yet.</p>
                    ) : (
                      <div>
                        <div className="h-32 flex items-end gap-1">
                          {last30DayTrend.map((point) => {
                            const height =
                              point.count === 0
                                ? 4
                                : Math.max(
                                    8,
                                    Math.round(
                                      (point.count / maxTrendCount) * 100,
                                    ),
                                  );
                            return (
                              <div
                                key={point.date}
                                className="h-full flex-1 min-w-[4px] flex items-end"
                                title={`${formatTrendDateLabel(point.date)}: ${point.count} visit${point.count === 1 ? "" : "s"}`}
                              >
                                <div
                                  className="w-full rounded-t-sm bg-gradient-to-t from-[#1D326D] to-[#3B5EA8]"
                                  style={{ height: `${height}%` }}
                                />
                              </div>
                            );
                          })}
                        </div>
                        <div className="mt-2 flex items-center justify-between text-[11px] text-[#6A7388]">
                          <span>
                            {last30DayTrend[0]
                              ? formatTrendDateLabel(last30DayTrend[0].date)
                              : ""}
                          </span>
                          <span>
                            {last30DayTrend[
                              Math.floor((last30DayTrend.length - 1) / 2)
                            ]
                              ? formatTrendDateLabel(
                                  last30DayTrend[
                                    Math.floor((last30DayTrend.length - 1) / 2)
                                  ].date,
                                )
                              : ""}
                          </span>
                          <span>
                            {last30DayTrend[last30DayTrend.length - 1]
                              ? formatTrendDateLabel(
                                  last30DayTrend[last30DayTrend.length - 1]
                                    .date,
                                )
                              : ""}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === "audit" && (
            <div className="p-4 sm:p-6">
              <div className="mb-6 rounded-xl border border-[#DFE6F1] bg-white shadow-sm p-5 sm:p-6">
                <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                  <div>
                    <h2 className="text-[#1D326D] text-xl">Audit Log</h2>
                    <p className="text-sm text-[#6A7388] mt-1">
                      Security and activity trail for system actions
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={handleExportAuditLogs}
                      className="h-11 px-4 inline-flex items-center gap-2 bg-[#1D326D] text-white rounded-lg hover:bg-[#14285b] active:scale-[0.99] transition-all duration-200"
                    >
                      <Download className="w-4 h-4" />
                      Export Audit Log
                    </button>
                  </div>
                </div>

                <div className="mt-5">
                  <div className="relative w-full md:w-[calc((100%-2rem)/3)]">
                    <Search className="w-4 h-4 text-[#7A859B] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={auditFilter}
                      onChange={(e) => setAuditFilter(e.target.value)}
                      placeholder="Search by action, user, or details"
                      className="w-full h-11 pl-11 pr-4 rounded-lg border border-[#D9E0EC] bg-[#FBFCFE] text-[#1F2D4E] placeholder:text-[#8A94A8] focus:outline-none focus:ring-2 focus:ring-[#1D326D]/20 focus:border-[#1D326D]/35 transition-colors duration-200"
                    />
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-gray-700 mb-2">
                      Start Date
                    </label>
                    <Popover
                      open={isAuditStartCalendarOpen}
                      onOpenChange={setIsAuditStartCalendarOpen}
                    >
                      <PopoverTrigger asChild>
                        <button
                          type="button"
                          className="w-full h-11 px-4 rounded-lg border border-[#D9E0EC] bg-white text-[#1F2D4E] hover:border-[#BFCBE0] focus:outline-none focus:ring-2 focus:ring-[#1D326D]/20 focus:border-[#1D326D]/35 transition-colors duration-200 inline-flex items-center justify-between"
                        >
                          <span
                            className={auditStartDate ? "" : "text-[#8A94A8]"}
                          >
                            {formatDateLabel(auditStartDate)}
                          </span>
                          <Calendar className="w-4 h-4 text-[#7A859B]" />
                        </button>
                      </PopoverTrigger>
                      <PopoverContent
                        align="start"
                        className="w-[300px] p-3 bg-white border border-[#DCE3EF] shadow-lg"
                      >
                        <div className="flex items-center justify-between mb-2">
                          <button
                            type="button"
                            onClick={() =>
                              setAuditStartMonth(
                                new Date(
                                  auditStartMonth.getFullYear(),
                                  auditStartMonth.getMonth() - 1,
                                  1,
                                ),
                              )
                            }
                            className="h-8 w-8 rounded-md border border-[#DCE3EF] hover:bg-[#F4F7FC] transition-colors"
                          >
                            <ChevronLeft className="w-4 h-4 mx-auto text-[#44516A]" />
                          </button>
                          <p className="text-sm text-[#1D326D] font-semibold">
                            {auditStartMonth.toLocaleDateString(undefined, {
                              month: "long",
                              year: "numeric",
                            })}
                          </p>
                          <button
                            type="button"
                            onClick={() =>
                              setAuditStartMonth(
                                new Date(
                                  auditStartMonth.getFullYear(),
                                  auditStartMonth.getMonth() + 1,
                                  1,
                                ),
                              )
                            }
                            className="h-8 w-8 rounded-md border border-[#DCE3EF] hover:bg-[#F4F7FC] transition-colors"
                          >
                            <ChevronRight className="w-4 h-4 mx-auto text-[#44516A]" />
                          </button>
                        </div>
                        <div className="grid grid-cols-7 gap-1 bg-white">
                          {dayHeaders.map((day) => (
                            <div
                              key={`start-${day}`}
                              className="text-[11px] text-[#75819A] text-center py-1"
                            >
                              {day}
                            </div>
                          ))}
                          {buildMonthGrid(auditStartMonth).map((cell) => {
                            const value = toDateOnly(cell.date);
                            const selected = auditStartDate === value;
                            return (
                              <button
                                key={`start-${cell.key}`}
                                type="button"
                                onClick={() => {
                                  setAuditStartDate(value);
                                  setAuditStartMonth(
                                    new Date(
                                      cell.date.getFullYear(),
                                      cell.date.getMonth(),
                                      1,
                                    ),
                                  );
                                  setIsAuditStartCalendarOpen(false);
                                }}
                                className={`h-8 rounded-md text-sm transition-colors ${
                                  selected
                                    ? "bg-[#1D326D] text-white"
                                    : cell.isCurrentMonth
                                      ? "text-[#24314C] hover:bg-[#EEF3FB]"
                                      : "text-[#A1ABBF] hover:bg-[#F5F7FB]"
                                }`}
                              >
                                {cell.date.getDate()}
                              </button>
                            );
                          })}
                        </div>
                      </PopoverContent>
                    </Popover>
                  </div>
                  <div>
                    <label className="block text-gray-700 mb-2">End Date</label>
                    <Popover
                      open={isAuditEndCalendarOpen}
                      onOpenChange={setIsAuditEndCalendarOpen}
                    >
                      <PopoverTrigger asChild>
                        <button
                          type="button"
                          className="w-full h-11 px-4 rounded-lg border border-[#D9E0EC] bg-white text-[#1F2D4E] hover:border-[#BFCBE0] focus:outline-none focus:ring-2 focus:ring-[#1D326D]/20 focus:border-[#1D326D]/35 transition-colors duration-200 inline-flex items-center justify-between"
                        >
                          <span
                            className={auditEndDate ? "" : "text-[#8A94A8]"}
                          >
                            {formatDateLabel(auditEndDate)}
                          </span>
                          <Calendar className="w-4 h-4 text-[#7A859B]" />
                        </button>
                      </PopoverTrigger>
                      <PopoverContent
                        align="start"
                        className="w-[300px] p-3 bg-white border border-[#DCE3EF] shadow-lg"
                      >
                        <div className="flex items-center justify-between mb-2">
                          <button
                            type="button"
                            onClick={() =>
                              setAuditEndMonth(
                                new Date(
                                  auditEndMonth.getFullYear(),
                                  auditEndMonth.getMonth() - 1,
                                  1,
                                ),
                              )
                            }
                            className="h-8 w-8 rounded-md border border-[#DCE3EF] hover:bg-[#F4F7FC] transition-colors"
                          >
                            <ChevronLeft className="w-4 h-4 mx-auto text-[#44516A]" />
                          </button>
                          <p className="text-sm text-[#1D326D] font-semibold">
                            {auditEndMonth.toLocaleDateString(undefined, {
                              month: "long",
                              year: "numeric",
                            })}
                          </p>
                          <button
                            type="button"
                            onClick={() =>
                              setAuditEndMonth(
                                new Date(
                                  auditEndMonth.getFullYear(),
                                  auditEndMonth.getMonth() + 1,
                                  1,
                                ),
                              )
                            }
                            className="h-8 w-8 rounded-md border border-[#DCE3EF] hover:bg-[#F4F7FC] transition-colors"
                          >
                            <ChevronRight className="w-4 h-4 mx-auto text-[#44516A]" />
                          </button>
                        </div>
                        <div className="grid grid-cols-7 gap-1 bg-white">
                          {dayHeaders.map((day) => (
                            <div
                              key={`end-${day}`}
                              className="text-[11px] text-[#75819A] text-center py-1"
                            >
                              {day}
                            </div>
                          ))}
                          {buildMonthGrid(auditEndMonth).map((cell) => {
                            const value = toDateOnly(cell.date);
                            const selected = auditEndDate === value;
                            return (
                              <button
                                key={`end-${cell.key}`}
                                type="button"
                                onClick={() => {
                                  setAuditEndDate(value);
                                  setAuditEndMonth(
                                    new Date(
                                      cell.date.getFullYear(),
                                      cell.date.getMonth(),
                                      1,
                                    ),
                                  );
                                  setIsAuditEndCalendarOpen(false);
                                }}
                                className={`h-8 rounded-md text-sm transition-colors ${
                                  selected
                                    ? "bg-[#1D326D] text-white"
                                    : cell.isCurrentMonth
                                      ? "text-[#24314C] hover:bg-[#EEF3FB]"
                                      : "text-[#A1ABBF] hover:bg-[#F5F7FB]"
                                }`}
                              >
                                {cell.date.getDate()}
                              </button>
                            );
                          })}
                        </div>
                      </PopoverContent>
                    </Popover>
                  </div>
                  <div className="flex items-end">
                    <button
                      onClick={() => {
                        setAuditStartDate("");
                        setAuditEndDate("");
                        setAuditStartMonth(new Date());
                        setAuditEndMonth(new Date());
                      }}
                      className="h-11 px-4 rounded-lg border border-[#D9E0EC] bg-[#F6F8FB] text-[#4B5873] hover:bg-[#EEF2F8] transition-colors duration-200 w-full md:w-auto"
                    >
                      Clear Dates
                    </button>
                  </div>
                </div>
              </div>

              {auditLoading ? (
                <div className="text-center py-10">
                  <Loader2 className="w-6 h-6 animate-spin text-[#1D326D] mx-auto" />
                </div>
              ) : auditError ? (
                <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 sm:p-6">
                  {auditError}
                </div>
              ) : auditLogs.length === 0 ? (
                <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 sm:p-6 text-gray-600">
                  No audit entries found.
                </div>
              ) : filteredAuditLogs.length === 0 ? (
                <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 sm:p-6 text-gray-600">
                  No audit entries match your filter.
                </div>
              ) : (
                <div className="border border-[#E3E7EF] rounded-2xl bg-[#F8FAFD] p-3 overflow-hidden">
                  <table className="w-full table-fixed text-sm">
                    <thead>
                      <tr>
                        <th className="w-[14%] px-2 py-2.5 text-left text-white bg-[#1E3775] text-[11px] font-semibold uppercase tracking-wide rounded-l-xl">
                          Timestamp
                        </th>
                        <th className="w-[12%] px-2 py-2.5 text-left text-white bg-[#1E3775] text-[11px] font-semibold uppercase tracking-wide">
                          Actor
                        </th>
                        <th className="w-[26%] px-2 py-2.5 text-left text-white bg-[#1E3775] text-[11px] font-semibold uppercase tracking-wide">
                          Action
                        </th>
                        <th className="w-[18%] px-2 py-2.5 text-left text-white bg-[#1E3775] text-[11px] font-semibold uppercase tracking-wide">
                          Log ID
                        </th>
                        <th className="w-[14%] px-2 py-2.5 text-left text-white bg-[#1E3775] text-[11px] font-semibold uppercase tracking-wide">
                          Status
                        </th>
                        <th className="w-[16%] px-2 py-2.5 text-left text-white bg-[#1E3775] text-[11px] font-semibold uppercase tracking-wide rounded-r-xl">
                          Details
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {pagedAuditLogs.map((log) => {
                        const status = getAuditStatus(log);
                        const isOpen = openAuditDetailsId === log.id;
                        return [
                          <tr
                            key={`${log.id}-main`}
                            className="border-b border-[#E8EDF5] hover:bg-[#F5F8FF]"
                          >
                            <td className="px-2 py-3 text-[#52607A]">
                              {formatAuditTimestamp(log.timestamp)}
                            </td>
                            <td className="px-2 py-3 text-[#52607A] break-words">
                              {getAuditRole(log)}
                            </td>
                            <td className="px-2 py-3 text-[#1D326D] break-words font-medium">
                              {formatAuditAction(log.action)}
                            </td>
                            <td className="px-2 py-3 text-[#52607A] break-words">
                              {getAuditRecordId(log)}
                            </td>
                            <td className="px-2 py-3">
                              <span
                                className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${
                                  status === "Success"
                                    ? "bg-[#E8F5EA] text-[#1E7F3F]"
                                    : "bg-[#FDECEC] text-[#B42318]"
                                }`}
                              >
                                {status}
                              </span>
                            </td>
                            <td className="px-2 py-3">
                              <button
                                type="button"
                                onClick={() =>
                                  setOpenAuditDetailsId((prev) =>
                                    prev === log.id ? null : log.id,
                                  )
                                }
                                className="h-8 px-3 rounded-md bg-[#1D4F91] text-white text-xs font-semibold hover:bg-[#173F74] transition-colors"
                              >
                                {isOpen ? "Hide" : "View"}
                              </button>
                            </td>
                          </tr>,
                          isOpen ? (
                            <tr
                              key={`${log.id}-details`}
                              className="border-b border-[#E8EDF5] last:border-b-0 bg-white"
                            >
                              <td colSpan={6} className="px-3 py-3">
                                <div className="rounded-lg border border-[#DDE3EE] bg-[#F8FAFD] overflow-hidden">
                                  <div className="px-3 py-2 border-b border-[#E6EBF3] bg-[#EFF3FA] text-[11px] font-semibold text-[#2E3B55]">
                                    Log Detail
                                  </div>
                                  <div className="grid grid-cols-1 md:grid-cols-2">
                                    {[
                                      { label: "Log ID", value: log.id },
                                      {
                                        label: "Timestamp",
                                        value: formatAuditTimestamp(log.timestamp),
                                      },
                                      {
                                        label: "User",
                                        value: getAuditActorName(log),
                                      },
                                      { label: "Actor", value: getAuditRole(log) },
                                      ...(getAuditActorRawRole(log) === "visitor"
                                        ? [
                                            {
                                              label: "Visitor Name",
                                              value: getAuditDetailFromKeys(
                                                log.details,
                                                ["visitorName", "actorName"],
                                              ),
                                            },
                                          ]
                                        : []),
                                      {
                                        label: "Action",
                                        value: formatAuditAction(log.action),
                                      },
                                      {
                                        label: "Status",
                                        value: getAuditStatus(log),
                                      },
                                      {
                                        label: "Old Value",
                                        value: getAuditDetailFromKeys(log.details, [
                                          "oldValue",
                                          "old",
                                          "previousValue",
                                          "before",
                                        ]),
                                      },
                                      {
                                        label: "New Value",
                                        value: getAuditDetailFromKeys(log.details, [
                                          "newValue",
                                          "new",
                                          "updatedValue",
                                          "after",
                                        ]),
                                      },
                                      {
                                        label: "IP Address",
                                        value: getAuditDetailFromKeys(log.details, [
                                          "ipAddress",
                                          "ip",
                                          "clientIp",
                                          "ip_address",
                                        ]),
                                      },
                                      {
                                        label: "Device",
                                        value: getAuditDetailFromKeys(log.details, [
                                          "device",
                                          "userAgent",
                                          "browser",
                                          "client",
                                        ]),
                                      },
                                      {
                                        label: "Reason",
                                        value: getAuditDetailFromKeys(log.details, [
                                          "reason",
                                          "decisionReason",
                                          "message",
                                          "note",
                                        ]),
                                      },
                                      {
                                        label: "Source",
                                        value: getAuditDetailFromKeys(log.details, [
                                          "source",
                                          "channel",
                                          "origin",
                                        ]),
                                      },
                                    ]
                                      .filter((item) => {
                                        const normalized = String(
                                          item.value ?? "",
                                        ).trim();
                                        return normalized.length > 0 && normalized !== "N/A";
                                      })
                                      .map((item) => (
                                      <div
                                        key={`${log.id}-${item.label}`}
                                        className="grid grid-cols-[120px_1fr] gap-2 px-3 py-2 border-b border-[#E9EDF5] even:md:border-l border-[#E9EDF5]"
                                      >
                                        <p className="text-[11px] font-semibold text-[#4B5873]">
                                          {item.label}
                                        </p>
                                        <p className="text-[11px] text-[#24314C] break-words">
                                          {item.value}
                                        </p>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              </td>
                            </tr>
                          ) : null,
                        ];
                      })}
                    </tbody>
                  </table>
                  <div className="mt-4 px-1 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <p className="text-sm text-[#5C667A]">
                      Showing {auditStartIndex}-{auditEndIndex} of {auditTotal}
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setAuditPage((prev) => Math.max(1, prev - 1))
                        }
                        disabled={auditPage <= 1}
                        className="h-9 px-3 rounded-lg border border-[#D9E0EC] bg-white text-[#1F2D4E] disabled:opacity-50 disabled:cursor-not-allowed hover:bg-[#F5F8FF]"
                      >
                        Previous
                      </button>
                      <span className="text-sm text-[#4B5873] min-w-[96px] text-center">
                        Page {auditPage} of {Math.max(1, auditTotalPages)}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setAuditPage((prev) =>
                            Math.min(Math.max(1, auditTotalPages), prev + 1),
                          )
                        }
                        disabled={auditPage >= auditTotalPages}
                        className="h-9 px-3 rounded-lg border border-[#D9E0EC] bg-white text-[#1F2D4E] disabled:opacity-50 disabled:cursor-not-allowed hover:bg-[#F5F8FF]"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer spacing */}
        <div className="h-10" />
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

      {showScrollNav && isScrolling ? (
        <button
          type="button"
          onClick={handleScrollNavClick}
          aria-label={showScrollUp ? "Scroll to top" : "Scroll to bottom"}
          className="fixed left-1/2 -translate-x-1/2 bottom-5 sm:bottom-6 z-40 w-9 h-9 rounded-full bg-white border border-[#D9DEE8] text-[#111827] shadow-sm hover:bg-[#F8FAFC] transition-colors duration-200 flex items-center justify-center"
        >
          {showScrollUp ? (
            <ArrowUp className="w-4 h-4" />
          ) : (
            <ArrowDown className="w-4 h-4" />
          )}
        </button>
      ) : null}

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
                  ? `Do you want to check out ${confirmAction.name || "this visitor"}?`
                  : `Do you want to ${
                      confirmAction.type === "approve" ? "approve" : "reject"
                    } ${confirmAction.name || "this visitor"}?`}
              </p>
              <div className="mt-6 flex items-center justify-center gap-3">
                <button
                  onClick={() => {
                    setConfirmAction(null);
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
