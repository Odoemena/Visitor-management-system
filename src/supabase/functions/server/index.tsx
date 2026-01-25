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
    allowHeaders: ["Content-Type", "Authorization", "apikey"],
    allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    exposeHeaders: ["Content-Length"],
    maxAge: 600,
  }),
);

// Utility: Generate unique ID
const generateId = () =>
  `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

// Utility: Create audit log
const createAuditLog = async (
  action: string,
  userId: string | null,
  details: any,
) => {
  const auditId = generateId();
  await kv.set(`audit:${auditId}`, {
    id: auditId,
    action,
    userId,
    details,
    timestamp: new Date().toISOString(),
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
      role: profile.role,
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
      role: adminProfile.role,
      createdAt: adminProfile.created_at,
    };
  }

  const userData = await kv.get(`user:${user.id}`);
  return userData;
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
    const validRoles = ["admin", "front_desk", "staff", "security"];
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

    await createAuditLog("user_signup", userId, { email, role });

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
        const { data: adminProfile } = await supabase
          .from("users")
          .select("id, email, name, role, created_at")
          .eq("id", userId)
          .maybeSingle();

        if (!adminProfile) {
          return c.json({ error: "User data not found" }, 404);
        }

        userData = {
          id: adminProfile.id,
          email: adminProfile.email,
          name: adminProfile.name,
          role: adminProfile.role,
          createdAt: adminProfile.created_at,
        };
      }
    }

    await createAuditLog("user_signin", userId, { email });

    return c.json({
      access_token: data.session.access_token,
      user: userData,
    });
  } catch (error) {
    console.log(`Error in signin: ${error}`);
    return c.json({ error: "Internal server error during signin" }, 500);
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

    await createAuditLog("visit_type_added", user.id, { visitType });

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
    const {
      visitorName,
      phone,
      email,
      organization,
      staffId,
      staffName,
      purpose,
      visitType,
    } = await c.req.json();

    // Validate required fields
    if (
      !visitorName ||
      !phone ||
      !staffId ||
      !staffName ||
      !purpose ||
      !visitType
    ) {
      return c.json({ error: "Missing required fields" }, 400);
    }

    const visitId = generateId();
    const visit = {
      id: visitId,
      visitorName,
      phone,
      email: email || null,
      organization: organization || null,
      staffId,
      staffName,
      purpose,
      visitType,
      status: "Pending Approval",
      createdAt: new Date().toISOString(),
      checkedInAt: null,
      checkedOutAt: null,
      rejectedReason: null,
      signature: null,
      duration: null,
    };

    await kv.set(`visit:${visitId}`, visit);

    // Add to visit index
    const visitIndex = (await kv.get("visit_index")) || [];
    visitIndex.push(visitId);
    await kv.set("visit_index", visitIndex);

    await createAuditLog("visit_created", null, {
      visitId,
      visitorName,
      staffId,
    });

    return c.json({ visit });
  } catch (error) {
    console.log(`Error creating visit: ${error}`);
    return c.json({ error: "Internal server error creating visit" }, 500);
  }
});

// Get all visits (with optional filters)
app.get("/visits", async (c) => {
  try {
    const user = await verifyAuth(c.req.raw);

    // Allow unauthenticated access for tablet polling
    const status = c.req.query("status");
    const visitType = c.req.query("visitType");
    const staffId = c.req.query("staffId");
    const startDate = c.req.query("startDate");
    const endDate = c.req.query("endDate");

    const visitIndex = (await kv.get("visit_index")) || [];
    let visits = [];

    for (const visitId of visitIndex) {
      const visit = await kv.get(`visit:${visitId}`);
      if (visit) {
        // Apply filters
        if (status && visit.status !== status) continue;
        if (visitType && visit.visitType !== visitType) continue;
        if (staffId && visit.staffId !== staffId) continue;
        if (startDate && visit.createdAt < startDate) continue;
        if (endDate && visit.createdAt > endDate) continue;

        // If user is staff, only show their visits
        if (user && user.role === "staff" && visit.staffId !== user.id)
          continue;

        visits.push(visit);
      }
    }

    // Sort by creation date (newest first)
    visits.sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );

    return c.json({ visits });
  } catch (error) {
    console.log(`Error getting visits: ${error}`);
    return c.json({ error: "Internal server error getting visits" }, 500);
  }
});

// Get visit by ID
app.get("/visits/:id", async (c) => {
  try {
    const visitId = c.req.param("id");
    const visit = await kv.get(`visit:${visitId}`);

    if (!visit) {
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
    const user = await verifyAuth(c.req.raw);

    if (!user || user.role !== "staff") {
      return c.json(
        { error: "Unauthorized - only staff can approve visits" },
        401,
      );
    }

    const visitId = c.req.param("id");
    const visit = await kv.get(`visit:${visitId}`);

    if (!visit) {
      return c.json({ error: "Visit not found" }, 404);
    }

    // Verify staff member is the one being visited
    if (visit.staffId !== user.id) {
      return c.json(
        { error: "Unauthorized - can only approve your own visits" },
        401,
      );
    }

    if (visit.status !== "Pending Approval") {
      return c.json(
        { error: "Visit cannot be approved in current status" },
        400,
      );
    }

    visit.status = "Approved";
    visit.approvedAt = new Date().toISOString();
    visit.approvedBy = user.id;

    await kv.set(`visit:${visitId}`, visit);
    await createAuditLog("visit_approved", user.id, {
      visitId,
      visitorName: visit.visitorName,
    });

    return c.json({ visit });
  } catch (error) {
    console.log(`Error approving visit: ${error}`);
    return c.json({ error: "Internal server error approving visit" }, 500);
  }
});

// Reject visit
app.put("/visits/:id/reject", async (c) => {
  try {
    const user = await verifyAuth(c.req.raw);

    if (!user || user.role !== "staff") {
      return c.json(
        { error: "Unauthorized - only staff can reject visits" },
        401,
      );
    }

    const visitId = c.req.param("id");
    const { reason } = await c.req.json();

    const visit = await kv.get(`visit:${visitId}`);

    if (!visit) {
      return c.json({ error: "Visit not found" }, 404);
    }

    // Verify staff member is the one being visited
    if (visit.staffId !== user.id) {
      return c.json(
        { error: "Unauthorized - can only reject your own visits" },
        401,
      );
    }

    if (visit.status !== "Pending Approval") {
      return c.json(
        { error: "Visit cannot be rejected in current status" },
        400,
      );
    }

    visit.status = "Rejected";
    visit.rejectedAt = new Date().toISOString();
    visit.rejectedBy = user.id;
    visit.rejectedReason = reason || "No reason provided";

    await kv.set(`visit:${visitId}`, visit);
    await createAuditLog("visit_rejected", user.id, {
      visitId,
      visitorName: visit.visitorName,
      reason,
    });

    return c.json({ visit });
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
    await createAuditLog("visit_checkin", null, {
      visitId,
      visitorName: visit.visitorName,
    });

    return c.json({ visit });
  } catch (error) {
    console.log(`Error checking in: ${error}`);
    return c.json({ error: "Internal server error during check-in" }, 500);
  }
});

// Check out visitor
app.put("/visits/:id/checkout", async (c) => {
  try {
    const visitId = c.req.param("id");

    const visit = await kv.get(`visit:${visitId}`);

    if (!visit) {
      return c.json({ error: "Visit not found" }, 404);
    }

    if (visit.status !== "Checked-In") {
      return c.json({ error: "Visit must be checked-in before checkout" }, 400);
    }

    const checkedOutAt = new Date().toISOString();
    visit.status = "Completed";
    visit.checkedOutAt = checkedOutAt;

    // Calculate duration in minutes
    if (visit.checkedInAt) {
      const checkinTime = new Date(visit.checkedInAt).getTime();
      const checkoutTime = new Date(checkedOutAt).getTime();
      visit.duration = Math.round((checkoutTime - checkinTime) / 60000); // minutes
    }

    await kv.set(`visit:${visitId}`, visit);
    await createAuditLog("visit_checkout", null, {
      visitId,
      visitorName: visit.visitorName,
      duration: visit.duration,
    });

    return c.json({ visit });
  } catch (error) {
    console.log(`Error checking out: ${error}`);
    return c.json({ error: "Internal server error during checkout" }, 500);
  }
});

// ==================== AUDIT ROUTES ====================

// Get audit logs
app.get("/audit", async (c) => {
  try {
    const user = await verifyAuth(c.req.raw);

    if (!user || !["admin", "front_desk", "security"].includes(user.role)) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    const auditLogs = (await kv.getByPrefix("audit:")) || [];

    // Sort by timestamp (newest first)
    auditLogs.sort(
      (a, b) =>
        new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
    );

    return c.json({ logs: auditLogs });
  } catch (error) {
    console.log(`Error getting audit logs: ${error}`);
    return c.json({ error: "Internal server error getting audit logs" }, 500);
  }
});

Deno.serve(app.fetch);
