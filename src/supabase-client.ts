import { createClient } from "@supabase/supabase-js";
import { projectId, publicAnonKey } from "./utils/supabase/info";

export const supabase = createClient(
  `https://${projectId || "invalid-project-id"}.supabase.co`,
  publicAnonKey || "invalid-anon-key",
);
