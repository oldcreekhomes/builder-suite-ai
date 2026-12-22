// Temporary one-off: stores two specific statement PDFs. Accepts only files
// whose SHA-256 matches, at fixed paths. Removed right after use.
import { createClient } from "npm:@supabase/supabase-js@2";

const P = "dfad3ec5-8955-4377-9c73-6c465f9941f8";
const ALLOWED: Record<string, string> = {
  "f2c42f729eb2c1b18d9ec0cc95de37bfc3f95237f54f6422c52ed37fc32bbffb":
    `${P}/3b1f6c52-7a0e-4a55-9d0b-5f2f6a1c1026_Bank Statements/2026-10-26 Statement - USB Central Bill Account 0368.pdf`,
  "675ebd0aa3b942c75d0937f3e5f1b6ef6788c2ffcf2ca078bc071667cf0b0aa3":
    `${P}/8e4d2a17-c3b9-4f60-8a71-2d9e0b7c1124_Bank Statements/2026-11-24 Statement - USB Central Bill Account 0368.pdf`,
};

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("no", { status: 405 });
  const bytes = new Uint8Array(await req.arrayBuffer());
  if (bytes.length > 1_000_000) return new Response("too large", { status: 413 });
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
  const path = ALLOWED[hex];
  if (!path) return new Response("not allowed", { status: 403 });
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { error } = await admin.storage.from("project-files").upload(path, bytes, {
    contentType: "application/pdf",
    upsert: true,
  });
  if (error) return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  return new Response(JSON.stringify({ path, size: bytes.length }), { headers: { "Content-Type": "application/json" } });
});
