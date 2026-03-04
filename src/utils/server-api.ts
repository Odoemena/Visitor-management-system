import { supabase } from "../supabase-client";
import { projectId, publicAnonKey } from "./supabase/info";

export type VisitStatus =
  | "Pending Approval"
  | "Approved"
  | "Checked-In"
  | "Completed"
  | "Rejected";

export interface VisitRecord {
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

export interface FetchVisitsParams {
  status?: VisitStatus;
  statuses?: VisitStatus[];
  start?: string;
  end?: string;
  visitorName?: string;
  hostStaff?: string;
  visitType?: string;
  page?: number;
  pageSize?: number;
}

export interface FrontDeskDashboardStats {
  pending_approval: number;
  in_progress: number;
  checked_in: number;
  completed: number;
  rejected: number;
  total_today: number;
}

export interface FrontDeskDashboardResponse {
  stats: FrontDeskDashboardStats;
  pendingVisits: VisitRecord[];
  visits: VisitRecord[];
}

export interface ReportSummaryResponse {
  totals: {
    total: number;
    pending: number;
    approved: number;
    rejected: number;
    completed: number;
  };
  avgDuration: number;
  visitTypes: Array<{ type: string; count: number }>;
  peakHours: Array<{ hour: number; count: number }>;
  hourlyBuckets: Array<{ hour: number; count: number }>;
  trend30d: Array<{ date: string; count: number }>;
  monthlyTrend12m: Array<{ month: string; count: number }>;
}

export interface FetchVisitsPageResponse {
  visits: VisitRecord[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

const apiBaseUrl = `https://${projectId}.supabase.co/functions/v1/server`;

const getAuthHeaders = async (includeJsonContentType = false) => {
  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData.session?.access_token;
  const roleSessionRaw =
    typeof window !== "undefined"
      ? window.localStorage.getItem("vms_role_session")
      : null;
  let roleSession: { email?: string; role?: string } | null = null;
  if (roleSessionRaw) {
    try {
      roleSession = JSON.parse(roleSessionRaw) as {
        email?: string;
        role?: string;
      };
    } catch {
      roleSession = null;
    }
  }

  const headers: Record<string, string> = {
    apikey: publicAnonKey,
  };
  if (includeJsonContentType) {
    headers["Content-Type"] = "application/json";
  }

  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  } else if (roleSession?.email && roleSession?.role) {
    headers["x-role-email"] = roleSession.email;
    headers["x-role"] = roleSession.role;
  }

  return headers;
};

export const fetchVisitsFromApi = async (params: FetchVisitsParams = {}) => {
  const headers = await getAuthHeaders();
  const query = new URLSearchParams();

  if (params.status) query.set("status", params.status);
  if (params.statuses?.length) query.set("statuses", params.statuses.join(","));
  if (params.start) query.set("start", params.start);
  if (params.end) query.set("end", params.end);
  if (params.visitorName?.trim()) query.set("visitorName", params.visitorName.trim());
  if (params.hostStaff?.trim()) query.set("hostStaff", params.hostStaff.trim());
  if (params.visitType?.trim()) query.set("visitType", params.visitType.trim());
  if (typeof params.page === "number" && Number.isFinite(params.page)) {
    query.set("page", String(params.page));
  }
  if (typeof params.pageSize === "number" && Number.isFinite(params.pageSize)) {
    query.set("pageSize", String(params.pageSize));
  }

  const response = await fetch(
    `${apiBaseUrl}/visits${query.toString() ? `?${query.toString()}` : ""}`,
    { headers },
  );
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(payload?.error || "Failed to fetch visits");
  }

  return (payload?.visits ?? []) as VisitRecord[];
};

export const fetchVisitsPageFromApi = async (
  params: FetchVisitsParams = {},
) => {
  const headers = await getAuthHeaders();
  const query = new URLSearchParams();

  if (params.status) query.set("status", params.status);
  if (params.statuses?.length) query.set("statuses", params.statuses.join(","));
  if (params.start) query.set("start", params.start);
  if (params.end) query.set("end", params.end);
  if (params.visitorName?.trim()) query.set("visitorName", params.visitorName.trim());
  if (params.hostStaff?.trim()) query.set("hostStaff", params.hostStaff.trim());
  if (params.visitType?.trim()) query.set("visitType", params.visitType.trim());
  query.set("page", String(params.page && params.page > 0 ? params.page : 1));
  query.set(
    "pageSize",
    String(params.pageSize && params.pageSize > 0 ? params.pageSize : 50),
  );

  const response = await fetch(
    `${apiBaseUrl}/visits?${query.toString()}`,
    { headers },
  );
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(payload?.error || "Failed to fetch visits");
  }

  const visits = (payload?.visits ?? []) as VisitRecord[];
  const total = Number(payload?.total ?? visits.length ?? 0);
  const page = Number(payload?.page ?? params.page ?? 1);
  const pageSize = Number(payload?.pageSize ?? params.pageSize ?? 50);
  const totalPages =
    Number(payload?.totalPages) || Math.max(1, Math.ceil(total / pageSize));

  return {
    visits,
    total,
    page,
    pageSize,
    totalPages,
  } as FetchVisitsPageResponse;
};

export const checkoutVisitFromApi = async (visitId: string) => {
  const headers = await getAuthHeaders(true);
  const response = await fetch(`${apiBaseUrl}/visits/${visitId}/checkout`, {
    method: "PUT",
    headers,
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(payload?.error || "Failed to check out visitor");
  }
  return payload;
};

export const createVisitFromApi = async (payload: {
  visitorName: string;
  phone: string;
  purpose: string;
  visitType: string;
  staffName: string;
}) => {
  const headers = await getAuthHeaders(true);
  const response = await fetch(`${apiBaseUrl}/visits`, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.error || "Failed to create visit");
  }
  return data;
};

export const fetchFrontDeskDashboardFromApi = async (params: {
  start: string;
  end: string;
  statusScope?: "pending" | "in_progress" | "approved" | "rejected" | "completed" | "total_today";
}) => {
  const headers = await getAuthHeaders();
  const query = new URLSearchParams({
    start: params.start,
    end: params.end,
  });
  if (params.statusScope) {
    query.set("statusScope", params.statusScope);
  }

  const response = await fetch(
    `${apiBaseUrl}/dashboard/frontdesk?${query.toString()}`,
    { headers },
  );
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(payload?.error || "Failed to load dashboard");
  }
  return payload as FrontDeskDashboardResponse;
};

export const fetchReportSummaryFromApi = async (params: {
  range: "daily" | "weekly" | "monthly" | "total";
  startDate?: string;
  endDate?: string;
}) => {
  const headers = await getAuthHeaders();
  const query = new URLSearchParams({
    range: params.range,
  });
  if (params.startDate) query.set("startDate", params.startDate);
  if (params.endDate) query.set("endDate", params.endDate);

  const response = await fetch(
    `${apiBaseUrl}/reports/summary?${query.toString()}`,
    { headers },
  );
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(payload?.error || "Failed to fetch report summary");
  }
  return payload as ReportSummaryResponse;
};
