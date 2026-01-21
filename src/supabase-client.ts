import { createClient } from "@supabase/supabase-js";

export const supabase = createClient(
  "https://twtksuaeqyqosgoaauia.supabase.co",
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InR3dGtzdWFlcXlxb3Nnb2FhdWlhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njc4Njg3NzIsImV4cCI6MjA4MzQ0NDc3Mn0.3LtKry416v4iHQhEQiqfzIyFeBX60vFhnSrr34xKocs",
);
