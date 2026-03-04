import { Hono } from "npm:hono";
import { cors } from "npm:hono/cors";
import { logger } from "npm:hono/logger";
import { createClient } from "npm:@supabase/supabase-js@2";
import * as kv from "./kv_store.tsx";

const app = new Hono().basePath("/server");

const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
const supabaseServiceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";

// Create Supabase client for auth (service role)
const supabase = createClient(supabaseUrl, supabaseServiceRoleKey);

const createUserClient = (accessToken: string) =>
  createClient(supabaseUrl, supabaseAnonKey, {
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  });

// Enable logger
app.use("*", logger(console.log));

// Enable CORS for all routes and methods
app.use(
  "/*",
  cors({
    origin: "*",
    allowHeaders: [
      "Content-Type",
      "Authorization",
      "apikey",
      "x-role-email",
      "x-role",
    ],
    allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    exposeHeaders: ["Content-Length"],
    maxAge: 600,
  }),
);

// Utility: Generate unique ID
const generateId = () =>
  `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

type AuditLogEntry = {
  id: string;
  action: string;
  user_id: string | null;
  details: Record<string, unknown> | null;
  timestamp: string;
};

type AuditActorContext = {
  actorName?: string | null;
  actorRole?: string | null;
};

// Utility: Create audit log
const createAuditLog = async (
  action: string,
  userId: string | null,
  details: Record<string, unknown> | null,
  actor?: AuditActorContext,
) => {
  const auditId = generateId();
  const timestamp = new Date().toISOString();
  const normalizedDetails: Record<string, unknown> = {
    ...(details && typeof details === "object" ? details : {}),
    actionTime: timestamp,
  };

  const actorName = String(
    actor?.actorName ??
      normalizedDetails.actorName ??
      normalizedDetails.frontDeskOfficerName ??
      normalizedDetails.visitorName ??
      normalizedDetails.email ??
      "",
  ).trim();
  if (actorName) {
    normalizedDetails.actorName = actorName;
  }

  const actorRole = normalizeRoleHeader(
    String(
      actor?.actorRole ??
        normalizedDetails.actorRole ??
        normalizedDetails.role ??
        normalizedDetails.userRole ??
        "",
    ).trim(),
  );
  if (actorRole && (action !== "visit_decision_notification" || actor?.actorRole)) {
    normalizedDetails.actorRole = actorRole;
  }

  const entry: AuditLogEntry = {
    id: auditId,
    action,
    user_id: userId,
    details: normalizedDetails,
    timestamp,
  };

  const { error } = await supabase.from("audit_logs").insert(entry);
  if (error) {
    console.log(`Error writing persistent audit log: ${error.message}`);
  }

  // Keep volatile fallback for local/dev environments.
  await kv.set(`audit:${auditId}`, {
    ...entry,
    userId: entry.user_id,
  });
};

// Utility: Verify auth token and get user
const verifyAuth = async (request: Request) => {
  const accessToken = request.headers.get("Authorization")?.split(" ")[1];
  if (!accessToken) {
    return null;
  }

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser(accessToken);
  if (error || !user) {
    return null;
  }

  const userClient = createUserClient(accessToken);
  const { data: profile } = await userClient
    .from("users")
    .select("id, email, name, role, created_at")
    .eq("id", user.id)
    .maybeSingle();

  if (profile) {
    return {
      id: profile.id,
      email: profile.email,
      name: profile.name,
      role: normalizeRoleHeader(profile.role),
      createdAt: profile.created_at,
    };
  }

  const { data: adminProfile } = await supabase
    .from("users")
    .select("id, email, name, role, created_at")
    .eq("id", user.id)
    .maybeSingle();

  if (adminProfile) {
    return {
      id: adminProfile.id,
      email: adminProfile.email,
      name: adminProfile.name,
      role: normalizeRoleHeader(adminProfile.role),
      createdAt: adminProfile.created_at,
    };
  }

  const userData = await kv.get(`user:${user.id}`);
  return userData;
};

const normalizeRoleHeader = (value: string | null) => {
  const raw = String(value ?? "")
    .trim()
    .toLowerCase();
  if (raw === "frontdesk" || raw === "front_desk" || raw === "front desk") {
    return "front_desk";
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
  return raw;
};

const verifyRoleHeader = async (request: Request) => {
  const email = request.headers.get("x-role-email");
  const role = normalizeRoleHeader(request.headers.get("x-role"));
  if (!email || !role) return null;
  const normalizedEmail = String(email).trim().toLowerCase();

  const { data: profile } = await supabase
    .from("users")
    .select("id, email, name, role, created_at")
    .eq("email", normalizedEmail)
    .maybeSingle();

  const normalizedProfileRole = normalizeRoleHeader(profile?.role ?? null);
  if (profile && normalizedProfileRole === role) {
    return {
      id: profile.id,
      email: profile.email,
      name: profile.name,
      role: normalizedProfileRole,
      createdAt: profile.created_at,
    };
  }

  // Fallback for role-login identities backed only by role_credentials.
  const { data: roleCredential } = await supabase
    .from("role_credentials")
    .select("id, email, role, created_at")
    .eq("email", normalizedEmail)
    .maybeSingle();

  const normalizedCredentialRole = normalizeRoleHeader(
    roleCredential?.role ?? null,
  );
  if (roleCredential && normalizedCredentialRole === role) {
    return {
      id: String(roleCredential.id),
      email: roleCredential.email,
      name: null,
      role: normalizedCredentialRole,
      createdAt: roleCredential.created_at,
    };
  }

  return null;
};

const privilegedRoles = ["admin", "front_desk", "security"] as const;
const verifyPrivilegedUser = async (request: Request) => {
  const user = (await verifyAuth(request)) ?? (await verifyRoleHeader(request));
  if (!user || !privilegedRoles.includes(user.role)) {
    return null;
  }
  return user;
};

const getRangeWindow = (range: string | null) => {
  const now = new Date();
  const normalized = String(range ?? "")
    .trim()
    .toLowerCase();

  if (normalized === "daily") {
    const day = now.toISOString().split("T")[0];
    return {
      start: new Date(`${day}T00:00:00`).toISOString(),
      end: new Date(`${day}T23:59:59.999`).toISOString(),
    };
  }

  if (normalized === "weekly") {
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

  if (normalized === "monthly") {
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    start.setHours(0, 0, 0, 0);
    const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    end.setHours(23, 59, 59, 999);
    return { start: start.toISOString(), end: end.toISOString() };
  }

  return null;
};

// Health check endpoint
app.get("/health", (c) => {
  return c.json({ status: "ok" });
});

app.notFound((c) => {
  return c.json({ error: "Not Found", path: c.req.path }, 404);
});

// ==================== AUTH ROUTES ====================

// Sign up
app.post("/auth/signup", async (c) => {
  try {
    const { email, password, name, role } = await c.req.json();

    if (!email || !password || !name || !role) {
      return c.json({ error: "Missing required fields" }, 400);
    }

    // Validate role
    const validRoles = ["admin", "front_desk", "staff"];
    if (!validRoles.includes(role)) {
      return c.json({ error: "Invalid role" }, 400);
    }

    // Create user in Supabase Auth
    const { data, error } = await supabase.auth.admin.createUser({
      email,
      password,
      user_metadata: { name, role },
      // Automatically confirm the user's email since an email server hasn't been configured.
      email_confirm: true,
    });

    if (error) {
      console.log(`Error creating user in auth: ${error.message}`);
      return c.json({ error: error.message }, 400);
    }

    // Store user data in KV
    const userId = data.user.id;
    const userData = {
      id: userId,
      email,
      name,
      role,
      createdAt: new Date().toISOString(),
    };

    await kv.set(`user:${userId}`, userData);

    await supabase.from("users").insert({
      id: userId,
      email,
      name,
      role,
    });

    // Add to user index
    const userIndex = (await kv.get("user_index")) || [];
    userIndex.push(userId);
    await kv.set("user_index", userIndex);

    await createAuditLog(
      "user_signup",
      userId,
      { email, role },
      {
        actorName: name,
        actorRole: role,
      },
    );

    return c.json({ user: userData });
  } catch (error) {
    console.log(`Error in signup: ${error}`);
    return c.json({ error: "Internal server error during signup" }, 500);
  }
});

// Sign in
app.post("/auth/signin", async (c) => {
  try {
    const { email, password } = await c.req.json();

    if (!email || !password) {
      return c.json({ error: "Missing email or password" }, 400);
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      console.log(`Error signing in: ${error.message}`);
      return c.json({ error: error.message }, 401);
    }

    const userId = data.user.id;
    let userData = await kv.get(`user:${userId}`);

    if (!userData) {
      const userClient = createUserClient(data.session.access_token);
      const { data: profile } = await userClient
        .from("users")
        .select("id, email, name, role, created_at")
        .eq("id", userId)
        .maybeSingle();

      if (profile) {
        userData = {
          id: profile.id,
          email: profile.email,
          name: profile.name,
          role: profile.role,
          createdAt: profile.created_at,
        };
      } else {
        const { data: adminProfile, error: adminProfileError } = await supabase
          .from("users")
          .select("id, email, name, role, created_at")
          .eq("id", userId)
          .maybeSingle();

        if (adminProfile) {
          userData = {
            id: adminProfile.id,
            email: adminProfile.email,
            name: adminProfile.name,
            role: adminProfile.role,
            createdAt: adminProfile.created_at,
          };
        } else {
          const authEmail = data.user.email;
          const { data: emailProfile, error: emailProfileError } =
            await supabase
              .from("users")
              .select("id, email, name, role, created_at")
              .eq("email", authEmail)
              .maybeSingle();

          if (!emailProfile) {
            return c.json(
              {
                error: "User data not found",
                auth_user_id: userId,
                auth_email: authEmail,
                profile_by_id: null,
                profile_by_email: null,
                profile_by_id_error: adminProfileError?.message || null,
                profile_by_email_error: emailProfileError?.message || null,
              },
              404,
            );
          }

          userData = {
            id: emailProfile.id,
            email: emailProfile.email,
            name: emailProfile.name,
            role: emailProfile.role,
            createdAt: emailProfile.created_at,
          };
        }
      }
    }

    await createAuditLog(
      "user_signin",
      userId,
      { email },
      {
        actorName: userData?.name ?? userData?.email ?? String(email),
        actorRole: userData?.role ?? null,
      },
    );

    return c.json({
      access_token: data.session.access_token,
      user: userData,
    });
  } catch (error) {
    console.log(`Error in signin: ${error}`);
    return c.json({ error: "Internal server error during signin" }, 500);
  }
});

// Role login (email + password)
app.post("/auth/role-login", async (c) => {
  try {
    const { email, password } = await c.req.json();

    if (!email || !password) {
      return c.json({ error: "Missing email or password" }, 400);
    }

    const { data, error } = await supabase.rpc("verify_role_login", {
      p_email: String(email).trim().toLowerCase(),
      p_password: String(password),
    });

    if (error) {
      console.log(`Error in role login: ${error.message}`);
      return c.json({ error: "Unable to verify credentials" }, 500);
    }

    const result = Array.isArray(data) ? data[0] : data;
    if (!result || !result.role) {
      return c.json({ error: "Invalid login credentials" }, 401);
    }

    const normalizedRole = normalizeRoleHeader(result.role);
    const { data: loginProfile } = await supabase
      .from("users")
      .select("id, email")
      .eq("email", String(result.email).trim().toLowerCase())
      .eq("role", normalizedRole)
      .maybeSingle();

    await createAuditLog(
      "user_signin",
      loginProfile?.id ?? null,
      {
        email: result.email,
        role: normalizedRole,
        method: "role_login",
      },
      {
        actorName: String(result.email),
        actorRole: normalizedRole,
      },
    );

    return c.json({
      session: {
        email: result.email,
        role: result.role,
      },
    });
  } catch (error) {
    console.log(`Error in role login: ${error}`);
    return c.json({ error: "Internal server error during login" }, 500);
  }
});

// Get session
app.get("/auth/session", async (c) => {
  try {
    const user = await verifyAuth(c.req.raw);

    if (!user) {
      return c.json({ user: null });
    }

    return c.json({ user });
  } catch (error) {
    console.log(`Error getting session: ${error}`);
    return c.json({ error: "Internal server error getting session" }, 500);
  }
});

// Sign out
app.post("/auth/signout", async (c) => {
  try {
    const accessToken = c.req.header("Authorization")?.split(" ")[1];

    if (accessToken) {
      await supabase.auth.admin.signOut(accessToken);
    }

    return c.json({ success: true });
  } catch (error) {
    console.log(`Error signing out: ${error}`);
    return c.json({ error: "Internal server error during signout" }, 500);
  }
});

// ==================== USER ROUTES ====================

// Get all users
app.get("/users", async (c) => {
  try {
    const user = await verifyAuth(c.req.raw);

    if (!user || !["admin", "front_desk"].includes(user.role)) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    const userIndex = (await kv.get("user_index")) || [];
    const users = [];

    for (const userId of userIndex) {
      const userData = await kv.get(`user:${userId}`);
      if (userData) {
        users.push(userData);
      }
    }

    return c.json({ users });
  } catch (error) {
    console.log(`Error getting users: ${error}`);
    return c.json({ error: "Internal server error getting users" }, 500);
  }
});

// Get staff members (for visitor check-in)
app.get("/users/staff", async (c) => {
  try {
    const userIndex = (await kv.get("user_index")) || [];
    const staff = [];

    for (const userId of userIndex) {
      const userData = await kv.get(`user:${userId}`);
      if (userData && userData.role === "staff") {
        staff.push({
          id: userData.id,
          name: userData.name,
          email: userData.email,
        });
      }
    }

    return c.json({ staff });
  } catch (error) {
    console.log(`Error getting staff: ${error}`);
    return c.json({ error: "Internal server error getting staff" }, 500);
  }
});

// Get user by ID
app.get("/users/:id", async (c) => {
  try {
    const user = await verifyAuth(c.req.raw);

    if (!user) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    const userId = c.req.param("id");
    const userData = await kv.get(`user:${userId}`);

    if (!userData) {
      return c.json({ error: "User not found" }, 404);
    }

    return c.json({ user: userData });
  } catch (error) {
    console.log(`Error getting user: ${error}`);
    return c.json({ error: "Internal server error getting user" }, 500);
  }
});

// ==================== VISIT TYPE ROUTES ====================

// Get visit types
app.get("/visit-types", async (c) => {
  try {
    const visitTypes = (await kv.get("visit_types")) || [
      "Visitor",
      "Customer",
      "Vendor",
      "Interview",
      "Employee Orientation",
    ];

    return c.json({ visitTypes });
  } catch (error) {
    console.log(`Error getting visit types: ${error}`);
    return c.json({ error: "Internal server error getting visit types" }, 500);
  }
});

// Add visit type (admin only)
app.post("/visit-types", async (c) => {
  try {
    const user = await verifyAuth(c.req.raw);

    if (!user || user.role !== "admin") {
      return c.json({ error: "Unauthorized" }, 401);
    }

    const { visitType } = await c.req.json();

    if (!visitType) {
      return c.json({ error: "Missing visit type" }, 400);
    }

    const visitTypes = (await kv.get("visit_types")) || [];
    if (!visitTypes.includes(visitType)) {
      visitTypes.push(visitType);
      await kv.set("visit_types", visitTypes);
    }

    await createAuditLog(
      "visit_type_added",
      user.id,
      { visitType },
      {
        actorName: user.name ?? user.email ?? user.id,
        actorRole: user.role,
      },
    );

    return c.json({ visitTypes });
  } catch (error) {
    console.log(`Error adding visit type: ${error}`);
    return c.json({ error: "Internal server error adding visit type" }, 500);
  }
});

// ==================== VISIT ROUTES ====================

// Create new visit request
app.post("/visits", async (c) => {
  try {
    const { visitorName, phone, staffName, purpose, visitType } =
      await c.req.json();

    // Validate required fields
    if (!visitorName || !phone || !staffName || !purpose || !visitType) {
      return c.json({ error: "Missing required fields" }, 400);
    }

    const checkInTime = new Date().toISOString();
    const { data: createdVisit, error } = await supabase
      .from("visits")
      .insert({
        visitor_name: String(visitorName).trim(),
        phone_number: String(phone).trim(),
        description: String(purpose).trim() || null,
        visit_type: String(visitType).trim(),
        host_staff: String(staffName).trim(),
        check_in_time: checkInTime,
        check_out_time: null,
        status: "Pending Approval",
        duration_minutes: null,
      })
      .select(
        "id, visitor_name, phone_number, description, visit_type, host_staff, check_in_time, check_out_time, status, duration_minutes, decision_reason",
      )
      .maybeSingle();

    if (error || !createdVisit) {
      return c.json({ error: error?.message || "Failed to create visit" }, 400);
    }

    await createAuditLog(
      "visit_created",
      null,
      {
        visitId: createdVisit.id,
        visitorName,
        hostStaff: staffName,
        source: "server_route",
      },
      {
        actorName: String(visitorName).trim() || "Visitor",
        actorRole: "visitor",
      },
    );

    return c.json({ visit: createdVisit });
  } catch (error) {
    console.log(`Error creating visit: ${error}`);
    return c.json({ error: "Internal server error creating visit" }, 500);
  }
});

// Get all visits (with optional filters)
app.get("/visits", async (c) => {
  try {
    const user = await verifyPrivilegedUser(c.req.raw);
    if (!user) return c.json({ error: "Unauthorized" }, 401);

    const status = c.req.query("status");
    const statuses = c.req.query("statuses");
    const visitType = c.req.query("visitType");
    const hostStaff = c.req.query("hostStaff");
    const visitorName = c.req.query("visitorName");
    const start = c.req.query("start");
    const end = c.req.query("end");
    const pageQuery = c.req.query("page");
    const pageSizeQuery = c.req.query("pageSize");
    const hasPagination =
      typeof pageQuery === "string" || typeof pageSizeQuery === "string";
    const page = Math.max(
      1,
      Number.parseInt(String(pageQuery ?? "1"), 10) || 1,
    );
    const pageSize = Math.min(
      200,
      Math.max(1, Number.parseInt(String(pageSizeQuery ?? "50"), 10) || 50),
    );

    let query = hasPagination
      ? supabase
          .from("visits")
          .select(
            "id, visitor_name, phone_number, description, visit_type, host_staff, check_in_time, check_out_time, status, duration_minutes, decision_reason",
            { count: "exact" },
          )
          .order("check_in_time", { ascending: false })
      : supabase
          .from("visits")
          .select(
            "id, visitor_name, phone_number, description, visit_type, host_staff, check_in_time, check_out_time, status, duration_minutes, decision_reason",
          )
          .order("check_in_time", { ascending: false });

    if (status) {
      query = query.eq("status", status);
    }

    if (statuses) {
      const statusList = statuses
        .split(",")
        .map((value) => value.trim())
        .filter(Boolean);
      if (statusList.length > 0) {
        query = query.in("status", statusList);
      }
    }

    if (start) {
      query = query.gte("check_in_time", start);
    }

    if (end) {
      query = query.lte("check_in_time", end);
    }

    if (visitType) {
      query = query.ilike("visit_type", `%${visitType}%`);
    }

    if (hostStaff) {
      query = query.ilike("host_staff", `%${hostStaff}%`);
    }

    if (visitorName) {
      query = query.ilike("visitor_name", `%${visitorName}%`);
    }

    if (hasPagination) {
      const offset = (page - 1) * pageSize;
      query = query.range(offset, offset + pageSize - 1);
    }

    const { data, error, count } = await query;
    if (error) {
      return c.json({ error: error.message || "Failed to fetch visits" }, 400);
    }

    if (hasPagination) {
      const total = typeof count === "number" ? count : 0;
      const totalPages = Math.max(1, Math.ceil(total / pageSize));
      return c.json({
        visits: data ?? [],
        total,
        page,
        pageSize,
        totalPages,
      });
    }

    return c.json({ visits: data ?? [] });
  } catch (error) {
    console.log(`Error getting visits: ${error}`);
    return c.json({ error: "Internal server error getting visits" }, 500);
  }
});

// Get visit by ID
app.get("/visits/:id", async (c) => {
  try {
    const user = await verifyPrivilegedUser(c.req.raw);
    if (!user) return c.json({ error: "Unauthorized" }, 401);

    const visitId = c.req.param("id");
    const { data: visit, error } = await supabase
      .from("visits")
      .select(
        "id, visitor_name, phone_number, description, visit_type, host_staff, check_in_time, check_out_time, status, duration_minutes, decision_reason",
      )
      .eq("id", visitId)
      .maybeSingle();

    if (error || !visit) {
      return c.json({ error: "Visit not found" }, 404);
    }

    return c.json({ visit });
  } catch (error) {
    console.log(`Error getting visit: ${error}`);
    return c.json({ error: "Internal server error getting visit" }, 500);
  }
});

// Approve visit
app.put("/visits/:id/approve", async (c) => {
  try {
    const user = await verifyPrivilegedUser(c.req.raw);
    if (!user) return c.json({ error: "Unauthorized" }, 401);

    const visitId = c.req.param("id");
    const { reason } = await c.req.json();
    const decisionReason = String(reason ?? "").trim();
    if (!decisionReason) {
      return c.json({ error: "Decision reason is required" }, 400);
    }

    const { data: visit, error: fetchError } = await supabase
      .from("visits")
      .select("id, visitor_name, status")
      .eq("id", visitId)
      .maybeSingle();

    if (fetchError || !visit) return c.json({ error: "Visit not found" }, 404);
    if (visit.status !== "Pending Approval") {
      return c.json(
        { error: "Visit cannot be approved in current status" },
        400,
      );
    }

    const { error: updateError } = await supabase
      .from("visits")
      .update({
        status: "Approved",
        decision_reason: decisionReason,
      })
      .eq("id", visitId);
    if (updateError) {
      return c.json(
        { error: updateError.message || "Failed to approve visit" },
        400,
      );
    }

    void createAuditLog(
      "visit_approved",
      user.id,
      {
        visitId,
        visitorName: visit.visitor_name,
        reason: decisionReason,
        source: "server_route",
      },
      {
        actorName: user.name ?? user.email ?? user.id,
        actorRole: user.role,
      },
    ).catch((error) => {
      console.log(`Error creating visit_approved audit log: ${error}`);
    });

    return c.json({ success: true });
  } catch (error) {
    console.log(`Error approving visit: ${error}`);
    return c.json({ error: "Internal server error approving visit" }, 500);
  }
});

// Reject visit
app.put("/visits/:id/reject", async (c) => {
  try {
    const user = await verifyPrivilegedUser(c.req.raw);
    if (!user) return c.json({ error: "Unauthorized" }, 401);

    const visitId = c.req.param("id");
    const { reason } = await c.req.json();
    const decisionReason = String(reason ?? "").trim();
    if (!decisionReason) {
      return c.json({ error: "Decision reason is required" }, 400);
    }

    const { data: visit, error: fetchError } = await supabase
      .from("visits")
      .select("id, visitor_name, status")
      .eq("id", visitId)
      .maybeSingle();

    if (fetchError || !visit) return c.json({ error: "Visit not found" }, 404);
    if (visit.status !== "Pending Approval") {
      return c.json(
        { error: "Visit cannot be rejected in current status" },
        400,
      );
    }

    const { error: updateError } = await supabase
      .from("visits")
      .update({
        status: "Rejected",
        decision_reason: decisionReason,
      })
      .eq("id", visitId);
    if (updateError) {
      return c.json(
        { error: updateError.message || "Failed to reject visit" },
        400,
      );
    }

    void createAuditLog(
      "visit_rejected",
      user.id,
      {
        visitId,
        visitorName: visit.visitor_name,
        reason: decisionReason,
        source: "server_route",
      },
      {
        actorName: user.name ?? user.email ?? user.id,
        actorRole: user.role,
      },
    ).catch((error) => {
      console.log(`Error creating visit_rejected audit log: ${error}`);
    });

    return c.json({ success: true });
  } catch (error) {
    console.log(`Error rejecting visit: ${error}`);
    return c.json({ error: "Internal server error rejecting visit" }, 500);
  }
});

// Complete check-in with signature
app.put("/visits/:id/checkin", async (c) => {
  try {
    const visitId = c.req.param("id");
    const { signature } = await c.req.json();

    if (!signature) {
      return c.json({ error: "Signature is required" }, 400);
    }

    const visit = await kv.get(`visit:${visitId}`);

    if (!visit) {
      return c.json({ error: "Visit not found" }, 404);
    }

    if (visit.status !== "Approved") {
      return c.json({ error: "Visit must be approved before check-in" }, 400);
    }

    visit.status = "Checked-In";
    visit.checkedInAt = new Date().toISOString();
    visit.signature = signature;

    await kv.set(`visit:${visitId}`, visit);
    await createAuditLog(
      "visit_checkin",
      null,
      {
        visitId,
        visitorName: visit.visitorName,
      },
      {
        actorName: String(visit.visitorName ?? "").trim() || "Visitor",
        actorRole: "visitor",
      },
    );

    return c.json({ visit });
  } catch (error) {
    console.log(`Error checking in: ${error}`);
    return c.json({ error: "Internal server error during check-in" }, 500);
  }
});

// Check out visitor
app.put("/visits/:id/checkout", async (c) => {
  try {
    const user = await verifyPrivilegedUser(c.req.raw);
    if (!user) return c.json({ error: "Unauthorized" }, 401);

    const visitId = c.req.param("id");
    const { data: visit, error: fetchError } = await supabase
      .from("visits")
      .select("id, visitor_name, status, check_in_time")
      .eq("id", visitId)
      .maybeSingle();

    if (fetchError || !visit) {
      return c.json({ error: "Visit not found" }, 404);
    }

    if (!["Approved", "Checked-In"].includes(String(visit.status ?? ""))) {
      return c.json({ error: "Visit must be checked-in before checkout" }, 400);
    }

    const checkedOutAt = new Date().toISOString();
    let durationMinutes: number | null = null;
    if (visit.check_in_time) {
      const checkInMs = new Date(visit.check_in_time).getTime();
      const checkoutMs = new Date(checkedOutAt).getTime();
      if (!Number.isNaN(checkInMs)) {
        durationMinutes = Math.max(
          0,
          Math.round((checkoutMs - checkInMs) / 60000),
        );
      }
    }

    const { data: updatedVisit, error: updateError } = await supabase
      .from("visits")
      .update({
        status: "Completed",
        check_out_time: checkedOutAt,
        duration_minutes: durationMinutes,
      })
      .eq("id", visitId)
      .select(
        "id, visitor_name, phone_number, description, visit_type, host_staff, check_in_time, check_out_time, status, duration_minutes, decision_reason",
      )
      .maybeSingle();

    if (updateError || !updatedVisit) {
      return c.json(
        { error: updateError?.message || "Failed to checkout visit" },
        400,
      );
    }

    await createAuditLog(
      "visit_checkout",
      user.id,
      {
        visitId,
        visitorName: visit.visitor_name,
        duration: durationMinutes,
        source: "server_route",
      },
      {
        actorName: user.name ?? user.email ?? user.id,
        actorRole: user.role,
      },
    );

    return c.json({ visit: updatedVisit });
  } catch (error) {
    console.log(`Error checking out: ${error}`);
    return c.json({ error: "Internal server error during checkout" }, 500);
  }
});

app.get("/dashboard/frontdesk", async (c) => {
  try {
    const user = await verifyPrivilegedUser(c.req.raw);
    if (!user) return c.json({ error: "Unauthorized" }, 401);

    const start = c.req.query("start");
    const end = c.req.query("end");
    const statusScope = String(c.req.query("statusScope") ?? "total_today");

    if (!start || !end) {
      return c.json({ error: "start and end are required" }, 400);
    }

    const { data, error } = await supabase
      .from("visits")
      .select(
        "id, visitor_name, phone_number, description, visit_type, host_staff, check_in_time, check_out_time, status, duration_minutes, decision_reason",
      )
      .gte("check_in_time", start)
      .lte("check_in_time", end)
      .order("check_in_time", { ascending: false });

    if (error) {
      return c.json(
        { error: error.message || "Failed to load dashboard" },
        400,
      );
    }

    const visits = (data ?? []) as Array<Record<string, unknown>>;
    const normalize = (value: unknown) => String(value ?? "").toLowerCase();
    const pendingVisits = visits.filter(
      (visit) => normalize(visit.status) === "pending approval",
    );

    const stats = visits.reduce(
      (acc, visit) => {
        const status = normalize(visit.status);
        if (status === "pending approval") {
          acc.pending_approval += 1;
          acc.in_progress += 1;
        }
        if (
          status === "approved" ||
          status === "checked-in" ||
          status === "completed"
        ) {
          acc.checked_in += 1;
          acc.in_progress += 1;
        }
        if (status === "completed") acc.completed += 1;
        if (status === "rejected") acc.rejected += 1;
        acc.total_today += 1;
        return acc;
      },
      {
        pending_approval: 0,
        in_progress: 0,
        checked_in: 0,
        completed: 0,
        rejected: 0,
        total_today: 0,
      },
    );

    const scopedVisits = visits.filter((visit) => {
      const status = normalize(visit.status);
      if (statusScope === "pending") return status === "pending approval";
      if (statusScope === "in_progress") {
        return ["pending approval", "approved", "checked-in"].includes(status);
      }
      if (statusScope === "approved") {
        return ["approved", "checked-in", "completed"].includes(status);
      }
      if (statusScope === "rejected") return status === "rejected";
      if (statusScope === "completed") return status === "completed";
      return true;
    });

    return c.json({
      stats,
      pendingVisits,
      visits: scopedVisits,
    });
  } catch (error) {
    console.log(`Error loading frontdesk dashboard: ${error}`);
    return c.json({ error: "Internal server error loading dashboard" }, 500);
  }
});

app.get("/reports/summary", async (c) => {
  try {
    const user = await verifyPrivilegedUser(c.req.raw);
    if (!user) return c.json({ error: "Unauthorized" }, 401);

    const range = String(c.req.query("range") ?? "daily");
    const startDate = c.req.query("startDate");
    const endDate = c.req.query("endDate");

    const rangeWindow = startDate || endDate ? null : getRangeWindow(range);

    const start =
      startDate && startDate.trim()
        ? new Date(`${startDate}T00:00:00`).toISOString()
        : rangeWindow?.start;
    const end =
      endDate && endDate.trim()
        ? new Date(`${endDate}T23:59:59.999`).toISOString()
        : rangeWindow?.end;

    let query = supabase
      .from("visits")
      .select("id, status, check_in_time, check_out_time, visit_type")
      .order("check_in_time", { ascending: false });

    if (start) query = query.gte("check_in_time", start);
    if (end) query = query.lte("check_in_time", end);

    const { data, error } = await query;
    if (error) {
      return c.json({ error: error.message || "Failed to fetch reports" }, 400);
    }

    const source = (data ?? []) as Array<{
      status: string | null;
      check_in_time: string | null;
      check_out_time: string | null;
      visit_type: string | null;
    }>;
    const normalize = (value: string | null) => value?.toLowerCase() ?? "";

    const totals = source.reduce(
      (acc, visit) => {
        const status = normalize(visit.status);
        if (status === "pending approval") acc.pending += 1;
        if (status === "approved") acc.approved += 1;
        if (status === "rejected") acc.rejected += 1;
        if (status === "completed") acc.completed += 1;
        acc.total += 1;
        return acc;
      },
      { total: 0, pending: 0, approved: 0, rejected: 0, completed: 0 },
    );

    const durationValues = source
      .map((visit) => {
        if (!visit.check_in_time || !visit.check_out_time) return null;
        const checkInMs = new Date(visit.check_in_time).getTime();
        const checkOutMs = new Date(visit.check_out_time).getTime();
        if (Number.isNaN(checkInMs) || Number.isNaN(checkOutMs)) return null;
        return Math.max(0, Math.round((checkOutMs - checkInMs) / 60000));
      })
      .filter((value): value is number => typeof value === "number");
    const avgDuration =
      durationValues.length > 0
        ? Math.round(
            durationValues.reduce((sum, value) => sum + value, 0) /
              durationValues.length,
          )
        : 0;

    const visitTypeCounts = source.reduce<Record<string, number>>(
      (acc, visit) => {
        const type = visit.visit_type?.trim() || "Unknown";
        acc[type] = (acc[type] ?? 0) + 1;
        return acc;
      },
      {},
    );
    const visitTypes = Object.entries(visitTypeCounts)
      .sort((a, b) => b[1] - a[1])
      .map(([type, count]) => ({ type, count }));

    const lagosHourFormatter = new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      hour12: false,
      timeZone: "Africa/Lagos",
    });
    const getLagosHour = (value: string) => {
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) return null;
      const hourText = lagosHourFormatter.format(date);
      const hour = Number.parseInt(hourText, 10);
      return Number.isNaN(hour) ? null : hour;
    };

    const hourlyBuckets = Array.from({ length: 24 }, (_, hour) => {
      const count = source.reduce((sum, visit) => {
        if (!visit.check_in_time) return sum;
        const lagosHour = getLagosHour(visit.check_in_time);
        return lagosHour === hour ? sum + 1 : sum;
      }, 0);
      return { hour, count };
    });

    const peakHours = [...hourlyBuckets]
      .filter((bucket) => bucket.count > 0)
      .sort((a, b) => b.count - a.count)
      .slice(0, 3);

    const now = new Date();
    const trendStart = new Date(now);
    trendStart.setDate(now.getDate() - 29);
    trendStart.setHours(0, 0, 0, 0);
    now.setHours(23, 59, 59, 999);

    const { data: trendRows } = await supabase
      .from("visits")
      .select("check_in_time")
      .gte("check_in_time", trendStart.toISOString())
      .lte("check_in_time", now.toISOString());

    const toDateOnly = (date: Date) => {
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, "0");
      const day = String(date.getDate()).padStart(2, "0");
      return `${year}-${month}-${day}`;
    };

    const counts = new Map<string, number>();
    for (let i = 0; i < 30; i += 1) {
      const day = new Date(trendStart);
      day.setDate(trendStart.getDate() + i);
      counts.set(toDateOnly(day), 0);
    }
    (trendRows ?? []).forEach((item: { check_in_time: string | null }) => {
      if (!item.check_in_time) return;
      const key = toDateOnly(new Date(item.check_in_time));
      if (!counts.has(key)) return;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    });
    const trend30d = Array.from(counts.entries()).map(([date, count]) => ({
      date,
      count,
    }));

    const toMonthOnly = (date: Date) => {
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, "0");
      return `${year}-${month}`;
    };

    const monthStart = new Date(
      now.getFullYear(),
      now.getMonth() - 11,
      1,
      0,
      0,
      0,
      0,
    );
    const monthEnd = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      23,
      59,
      59,
      999,
    );

    const { data: monthlyRows } = await supabase
      .from("visits")
      .select("check_in_time")
      .gte("check_in_time", monthStart.toISOString())
      .lte("check_in_time", monthEnd.toISOString());

    const monthlyCounts = new Map<string, number>();
    for (let i = 0; i < 12; i += 1) {
      const month = new Date(
        monthStart.getFullYear(),
        monthStart.getMonth() + i,
        1,
      );
      monthlyCounts.set(toMonthOnly(month), 0);
    }

    (monthlyRows ?? []).forEach((item: { check_in_time: string | null }) => {
      if (!item.check_in_time) return;
      const key = toMonthOnly(new Date(item.check_in_time));
      if (!monthlyCounts.has(key)) return;
      monthlyCounts.set(key, (monthlyCounts.get(key) ?? 0) + 1);
    });

    const monthlyTrend12m = Array.from(monthlyCounts.entries()).map(
      ([month, count]) => ({
        month,
        count,
      }),
    );

    return c.json({
      totals,
      avgDuration,
      visitTypes,
      peakHours,
      hourlyBuckets,
      trend30d,
      monthlyTrend12m,
    });
  } catch (error) {
    console.log(`Error loading report summary: ${error}`);
    return c.json({ error: "Internal server error loading reports" }, 500);
  }
});

// Tablet sign-out by phone number (with ambiguity handling)
app.post("/visits/signout", async (c) => {
  try {
    const user =
      (await verifyAuth(c.req.raw)) ?? (await verifyRoleHeader(c.req.raw));
    if (
      !user ||
      !["admin", "front_desk", "security", "visitor"].includes(user.role)
    ) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    const { query, visitId } = await c.req.json();

    const normalizeName = (value: string) =>
      value.trim().replace(/\s+/g, " ").toLowerCase();
    const normalizePhone = (value: string) => value.replace(/\D+/g, "");

    const completeVisitSignout = async (visit: {
      id: string;
      visitor_name: string | null;
      check_in_time: string | null;
    }) => {
      const checkOutTime = new Date();
      let durationMinutes: number | null = null;

      if (visit.check_in_time) {
        const checkInMs = new Date(visit.check_in_time).getTime();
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
        .eq("id", visit.id)
        .is("check_out_time", null);

      if (updateError) {
        return c.json(
          { error: updateError.message || "Failed to complete sign out" },
          400,
        );
      }

      await createAuditLog(
        "visit_checkout",
        user.id,
        {
          visitId: visit.id,
          visitorName: visit.visitor_name,
          duration: durationMinutes,
          source: "tablet_signout_edge",
        },
        {
          actorName: user.name ?? user.email ?? user.id,
          actorRole: user.role,
        },
      );

      return c.json({
        signedOut: true,
        visit: {
          id: visit.id,
          visitorName: visit.visitor_name,
        },
      });
    };

    if (visitId) {
      const { data: visit, error: visitError } = await supabase
        .from("visits")
        .select("id, visitor_name, check_in_time")
        .eq("id", String(visitId))
        .is("check_out_time", null)
        .maybeSingle();

      if (visitError || !visit) {
        return c.json({ error: "Active visit not found" }, 404);
      }

      return await completeVisitSignout(visit);
    }

    const rawQuery = String(query ?? "").trim();
    if (!rawQuery) {
      return c.json({ error: "Phone number is required" }, 400);
    }

    const normalizedQueryPhone = normalizePhone(rawQuery);
    if (normalizedQueryPhone.length !== 11) {
      return c.json({ error: "Phone number must be 11 digits" }, 400);
    }

    const { data: activeVisits, error: activeVisitsError } = await supabase
      .from("visits")
      .select("id, visitor_name, phone_number, check_in_time, host_staff")
      .is("check_out_time", null)
      .order("check_in_time", { ascending: false })
      .limit(400);

    if (activeVisitsError) {
      return c.json(
        { error: activeVisitsError.message || "Failed to load active visits" },
        400,
      );
    }

    const exactMatches = (activeVisits ?? []).filter((visit) => {
      const visitPhone = normalizePhone(String(visit.phone_number ?? ""));
      return visitPhone === normalizedQueryPhone;
    });

    if (exactMatches.length === 1) {
      return await completeVisitSignout(exactMatches[0]);
    }

    const matches = exactMatches
      .slice(0, 20)
      .map((visit) => ({
        id: visit.id,
        visitorName: visit.visitor_name,
        phoneNumber: visit.phone_number,
        checkInTime: visit.check_in_time,
        hostStaff: visit.host_staff,
      }));

    if (matches.length === 0) {
      return c.json(
        {
          signedOut: false,
          requiresSelection: false,
          message: "No active visit found for the provided phone number.",
        },
        404,
      );
    }

    if (matches.length === 1) {
      const [singleMatch] = matches;
      const { data: visit, error: visitError } = await supabase
        .from("visits")
        .select("id, visitor_name, check_in_time")
        .eq("id", singleMatch.id)
        .is("check_out_time", null)
        .maybeSingle();

      if (visitError || !visit) {
        return c.json({ error: "Active visit not found" }, 404);
      }

      return await completeVisitSignout(visit);
    }

    return c.json({
      signedOut: false,
      requiresSelection: true,
      matches,
    });
  } catch (error) {
    console.log(`Error in visit signout: ${error}`);
    return c.json({ error: "Internal server error during sign out" }, 500);
  }
});

const sendEmailNotification = async (
  to: string[],
  subject: string,
  text: string,
  html?: string,
  attachments?: Array<Record<string, unknown>>,
) => {
  const resendApiKey = Deno.env.get("RESEND_API_KEY") ?? "";
  const emailFrom = Deno.env.get("EMAIL_FROM") ?? "";
  if (!resendApiKey || !emailFrom || to.length === 0) {
    return { sent: false, reason: "Email provider is not configured" };
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${resendApiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: emailFrom,
      to,
      subject,
      text,
      ...(html ? { html } : {}),
      ...(attachments && attachments.length > 0 ? { attachments } : {}),
    }),
  });

  return {
    sent: response.ok,
    reason: response.ok ? "" : await response.text(),
  };
};

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/i;

const normalizeEmail = (value: unknown) =>
  String(value ?? "")
    .trim()
    .toLowerCase();

const isValidEmail = (value: string) => emailRegex.test(value);
const escapeHtml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
const formatDisplayDateTime = (value: string) => {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

// Send visit decision notification emails
app.post("/notifications/visit-decision", async (c) => {
  try {
    const user =
      (await verifyAuth(c.req.raw)) ?? (await verifyRoleHeader(c.req.raw));
    if (!user || !["admin", "front_desk", "security"].includes(user.role)) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    const { visitId, decision, reason, hostEmail } = await c.req.json();
    if (!visitId || !decision || !reason) {
      return c.json(
        { error: "visitId, decision and reason are required" },
        400,
      );
    }

    const { data: visit, error: visitError } = await supabase
      .from("visits")
      .select("id, visitor_name, host_staff, visit_type, description")
      .eq("id", String(visitId))
      .maybeSingle();
    if (visitError || !visit) {
      return c.json({ error: "Visit not found" }, 404);
    }

    const { data: receptionUsers } = await supabase
      .from("users")
      .select("email")
      .eq("role", "front_desk");

    const staffName = String(visit.host_staff ?? "").trim();
    let staffRecipients: Array<{ email: string }> = [];
    if (staffName) {
      const { data } = await supabase
        .from("users")
        .select("email")
        .eq("role", "staff")
        .eq("name", staffName);
      staffRecipients = data ?? [];
    }

    const hostEmailFromPayload = normalizeEmail(hostEmail);
    const hostEmailFromVisit = normalizeEmail(visit.host_staff);
    const testNotificationEmail = normalizeEmail(
      Deno.env.get("TEST_NOTIFICATION_EMAIL"),
    );

    const extraRecipients = [
      hostEmailFromPayload,
      hostEmailFromVisit,
      testNotificationEmail,
    ].filter((email) => isValidEmail(email));

    const recipients = Array.from(
      new Set(
        [...(receptionUsers ?? []), ...staffRecipients]
          .map((entry) =>
            String(entry.email ?? "")
              .trim()
              .toLowerCase(),
          )
          .concat(extraRecipients)
          .filter(Boolean),
      ),
    );

    const visitorName = String(visit.visitor_name ?? "A visitor");
    const rawHostName = String(visit.host_staff ?? "").trim();
    const hostName =
      ["n/a", "na", "unknown", "unknown host"].includes(
        rawHostName.toLowerCase(),
      )
        ? ""
        : rawHostName;
    const description = String(visit.description ?? "No description provided");
    const visitType = String(visit.visit_type ?? "N/A");
    const decisionReason = String(reason ?? "").trim() || "N/A";
    const decisionTime = new Date().toISOString();
    const decisionTimeLabel = formatDisplayDateTime(decisionTime);
    const actorLabel = "Front Desk";
    const emailLogoUrl =
      Deno.env.get("EMAIL_LOGO_URL")?.trim() ||
      "https://twtksuaeqyqosgoaauia.supabase.co/storage/v1/object/public/public-asset/FMDQ-Logo.png";

    const subject =
      decision === "Approved"
        ? `Visitor waiting: ${visitorName}`
        : `Visitor update: ${visitorName} (${decision})`;

    const body =
      decision === "Approved"
        ? [
            `Hello${hostName ? ` ${hostName}` : ""},`,
            ``,
            `${visitorName} is waiting to see you.`,
            `Description: ${description}`,
            `Visit type: ${visitType}`,
            `Approved by: ${actorLabel}`,
            `Time: ${decisionTimeLabel}`,
          ].join("\n")
        : [
            `Hello${hostName ? ` ${hostName}` : ""},`,
            ``,
            `A visit request from ${visitorName} has been ${decision.toLowerCase()}.`,
            `Description: ${description}`,
            `Visit type: ${visitType}`,
            `Reason: ${decisionReason}`,
            `Updated by: ${actorLabel}`,
            `Time: ${decisionTimeLabel}`,
          ].join("\n");

    const greeting = `Hello${hostName ? ` ${hostName}` : ""},`;
    const decisionSentence =
      decision === "Approved"
        ? `${visitorName} is waiting to see you.`
        : `A visit request from ${visitorName} has been ${decision.toLowerCase()}.`;
    const activityLabel = decision === "Approved" ? "Approved by" : "Updated by";

    const bodyHtml = `<!doctype html>
<html>
  <body style="margin:0;padding:0;background:#f4f7fc;font-family:Segoe UI,Arial,sans-serif;color:#1f2d4e;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f4f7fc;padding:24px 0;">
      <tr>
        <td align="center">
          <table role="presentation" width="640" cellspacing="0" cellpadding="0" style="max-width:640px;width:100%;background:#ffffff;border:1px solid #dde3ee;border-radius:12px;overflow:hidden;">
            <tr>
              <td style="background:#1D326D;padding:18px 24px;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                  <tr>
                    <td style="vertical-align:middle;">
                      <div style="display:inline-block;background:#ffffff;border-radius:8px;padding:6px 10px;">
                        <img src="cid:company-logo" alt="FMDQ Logo" style="height:34px;display:block;" />
                      </div>
                    </td>
                    <td style="vertical-align:middle;text-align:right;color:#ffffff;font-size:14px;">
                      Visitor Management Notification
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="padding:24px;">
                <p style="margin:0 0 14px 0;font-size:16px;color:#1D326D;font-weight:600;">${escapeHtml(greeting)}</p>
                <p style="margin:0 0 18px 0;font-size:15px;color:#24314c;">${escapeHtml(decisionSentence)}</p>
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;background:#f8fafd;border:1px solid #e3e8f2;border-radius:8px;overflow:hidden;">
                  <tr>
                    <td style="padding:10px 12px;border-bottom:1px solid #e3e8f2;color:#4b5873;font-size:13px;width:35%;">Visitor Name</td>
                    <td style="padding:10px 12px;border-bottom:1px solid #e3e8f2;color:#1f2d4e;font-size:13px;">${escapeHtml(visitorName)}</td>
                  </tr>
                  <tr>
                    <td style="padding:10px 12px;border-bottom:1px solid #e3e8f2;color:#4b5873;font-size:13px;">Visit Type</td>
                    <td style="padding:10px 12px;border-bottom:1px solid #e3e8f2;color:#1f2d4e;font-size:13px;">${escapeHtml(visitType)}</td>
                  </tr>
                  <tr>
                    <td style="padding:10px 12px;border-bottom:1px solid #e3e8f2;color:#4b5873;font-size:13px;">Description</td>
                    <td style="padding:10px 12px;border-bottom:1px solid #e3e8f2;color:#1f2d4e;font-size:13px;">${escapeHtml(description)}</td>
                  </tr>
                  ${
                    decision === "Approved"
                      ? ""
                      : `<tr>
                    <td style="padding:10px 12px;border-bottom:1px solid #e3e8f2;color:#4b5873;font-size:13px;">Reason</td>
                    <td style="padding:10px 12px;border-bottom:1px solid #e3e8f2;color:#1f2d4e;font-size:13px;">${escapeHtml(decisionReason)}</td>
                  </tr>`
                  }
                  <tr>
                    <td style="padding:10px 12px;border-bottom:1px solid #e3e8f2;color:#4b5873;font-size:13px;">${escapeHtml(activityLabel)}</td>
                    <td style="padding:10px 12px;border-bottom:1px solid #e3e8f2;color:#1f2d4e;font-size:13px;">${escapeHtml(actorLabel)}</td>
                  </tr>
                  <tr>
                    <td style="padding:10px 12px;color:#4b5873;font-size:13px;">Time</td>
                    <td style="padding:10px 12px;color:#1f2d4e;font-size:13px;">${escapeHtml(decisionTimeLabel)}</td>
                  </tr>
                </table>
                <p style="margin:18px 0 0 0;font-size:13px;color:#6b7488;">Powered by <span style="color:#CC9333;font-weight:600;">iQx Consult Limited.</span></p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

    const emailResult = await sendEmailNotification(
      recipients,
      subject,
      body,
      bodyHtml,
      [
        {
          path: emailLogoUrl,
          filename: "FMDQ-Logo.png",
          content_id: "company-logo",
          content_disposition: "inline",
        },
      ],
    );
    await createAuditLog("visit_decision_notification", user.id, {
      visitId,
      decision,
      recipients,
      hostEmailProvided: hostEmailFromPayload || null,
      emailSent: emailResult.sent,
      providerMessage: emailResult.reason || null,
    });

    return c.json({
      success: true,
      sent: emailResult.sent,
      recipients,
      message: emailResult.reason || "Notification processed",
    });
  } catch (error) {
    console.log(`Error sending decision notification: ${error}`);
    return c.json(
      { error: "Internal server error sending decision notification" },
      500,
    );
  }
});

// ==================== AUDIT ROUTES ====================

// Create audit log
app.post("/audit/log", async (c) => {
  try {
    const user =
      (await verifyAuth(c.req.raw)) ?? (await verifyRoleHeader(c.req.raw));

    if (
      !user ||
      !["admin", "front_desk", "security", "staff", "visitor"].includes(
        user.role,
      )
    ) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    const { action, details, userId } = await c.req.json();
    const normalizedAction = String(action ?? "").trim();
    if (!normalizedAction) {
      return c.json({ error: "Action is required" }, 400);
    }

    const normalizedDetails =
      details && typeof details === "object" ? details : {};
    const source = String(normalizedDetails.source ?? "")
      .trim()
      .toLowerCase();
    const visitorActorName = String(normalizedDetails.visitorName ?? "").trim();
    const isTabletVisitCreation =
      normalizedAction === "visit_created" && source === "tablet_checkin";

    const actorContext = isTabletVisitCreation
      ? {
          actorName: visitorActorName || "Visitor",
          actorRole: "visitor",
        }
      : {
          actorName: user.name ?? user.email ?? user.id,
          actorRole: user.role,
        };

    await createAuditLog(
      normalizedAction,
      typeof userId === "string" && userId.trim() ? userId : user.id,
      normalizedDetails,
      actorContext,
    );

    return c.json({ success: true });
  } catch (error) {
    console.log(`Error creating audit log: ${error}`);
    return c.json({ error: "Internal server error creating audit log" }, 500);
  }
});

// Get audit logs
app.get("/audit", async (c) => {
  try {
    const user =
      (await verifyAuth(c.req.raw)) ?? (await verifyRoleHeader(c.req.raw));

    if (!user || !["admin", "front_desk", "security"].includes(user.role)) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    const resolveRolesByUserIds = async (ids: string[]) => {
      const roleByUserId = new Map<string, string>();
      if (ids.length === 0) return roleByUserId;

      const { data: userRoles } = await supabase
        .from("users")
        .select("id, role")
        .in("id", ids);

      (userRoles ?? []).forEach((entry) => {
        const id = String(entry.id ?? "");
        const role = normalizeRoleHeader(String(entry.role ?? ""));
        if (id && role) {
          roleByUserId.set(id, role);
        }
      });

      const unresolvedIds = ids.filter((id) => !roleByUserId.has(id));
      const numericRoleCredentialIds = unresolvedIds
        .map((id) => Number(id))
        .filter((value) => Number.isFinite(value));

      if (numericRoleCredentialIds.length > 0) {
        const { data: credentialRoles } = await supabase
          .from("role_credentials")
          .select("id, role")
          .in("id", numericRoleCredentialIds);
        (credentialRoles ?? []).forEach((entry) => {
          const id = String(entry.id ?? "");
          const role = normalizeRoleHeader(String(entry.role ?? ""));
          if (id && role) {
            roleByUserId.set(id, role);
          }
        });
      }

      return roleByUserId;
    };

    const resolveFallbackActorRole = (
      action: string,
      details: Record<string, unknown>,
    ) => {
      const normalizedAction = String(action ?? "").trim().toLowerCase();
      if (normalizedAction === "visit_decision_notification") {
        return null;
      }
      if (
        normalizedAction === "visit_created" ||
        normalizedAction === "visit_checkin" ||
        String(details.source ?? "").toLowerCase().includes("tablet")
      ) {
        return "visitor";
      }
      return "system";
    };

    const { data, error } = await supabase
      .from("audit_logs")
      .select("id, action, user_id, details, timestamp")
      .order("timestamp", { ascending: false })
      .limit(1000);

    if (!error && data) {
      const userIds = Array.from(
        new Set(
          data
            .map((row) => (row.user_id ? String(row.user_id) : ""))
            .filter((value) => value.length > 0),
        ),
      );
      const roleByUserId = await resolveRolesByUserIds(userIds);

      return c.json({
        logs: data.map((row) => {
          const details =
            row.details && typeof row.details === "object" ? row.details : {};
          const persistedActorRole =
            typeof details.actorRole === "string"
              ? normalizeRoleHeader(details.actorRole)
              : typeof details.role === "string"
                ? normalizeRoleHeader(details.role)
                : typeof details.userRole === "string"
                  ? normalizeRoleHeader(details.userRole)
                  : null;
          const resolvedActorRole =
            persistedActorRole ||
            (row.user_id ? roleByUserId.get(String(row.user_id)) ?? null : null);
          const fallbackActorRole = resolveFallbackActorRole(row.action, details);
          const finalActorRole = resolvedActorRole ?? fallbackActorRole;
          if (finalActorRole) {
            details.actorRole = finalActorRole;
          }
          const userName =
            typeof details.actorName === "string"
              ? details.actorName
              : typeof details.frontDeskOfficerName === "string"
                ? details.frontDeskOfficerName
                : null;
          return {
            id: row.id,
            action: row.action,
            userId: row.user_id,
            userName,
            details,
            timestamp: row.timestamp,
          };
        }),
      });
    }

    if (error) {
      console.log(
        `Persistent audit read failed, falling back to KV: ${error.message}`,
      );
    }

    const auditLogs = ((await kv.getByPrefix("audit:")) || []) as Array<{
      id: string;
      action: string;
      userId?: string | null;
      user_id?: string | null;
      details?: Record<string, unknown> | null;
      timestamp: string;
    }>;

    auditLogs.sort(
      (a, b) =>
        new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
    );

    const kvUserIds = Array.from(
      new Set(
        auditLogs
          .map((log) => String(log.userId ?? log.user_id ?? "").trim())
          .filter((value) => value.length > 0),
      ),
    );
    const kvRoleByUserId = await resolveRolesByUserIds(kvUserIds);

    return c.json({
      logs: auditLogs.map((log) => {
        const details =
          log.details && typeof log.details === "object" ? log.details : {};
        const persistedActorRole =
          typeof details.actorRole === "string"
            ? normalizeRoleHeader(details.actorRole)
            : typeof details.role === "string"
              ? normalizeRoleHeader(details.role)
              : typeof details.userRole === "string"
                ? normalizeRoleHeader(details.userRole)
                : null;
        const logUserId = String(log.userId ?? log.user_id ?? "").trim();
        const resolvedActorRole =
          persistedActorRole ||
          (logUserId ? kvRoleByUserId.get(logUserId) ?? null : null);
        const fallbackActorRole = resolveFallbackActorRole(log.action, details);
        const finalActorRole = resolvedActorRole ?? fallbackActorRole;
        if (finalActorRole) {
          details.actorRole = finalActorRole;
        }
        const userName =
          typeof details.actorName === "string"
            ? details.actorName
            : typeof details.frontDeskOfficerName === "string"
              ? details.frontDeskOfficerName
              : null;
        return {
          id: log.id,
          action: log.action,
          userId: log.userId ?? log.user_id ?? null,
          userName,
          details,
          timestamp: log.timestamp,
        };
      }),
    });
  } catch (error) {
    console.log(`Error getting audit logs: ${error}`);
    return c.json({ error: "Internal server error getting audit logs" }, 500);
  }
});

Deno.serve(app.fetch);
