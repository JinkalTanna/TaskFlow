import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { loadEnv } from "vite";

// Include non-VITE_ env vars so Vercel's Supabase integration works out of the box.
// Only public URL and publishable/anon keys are ever forwarded to the client bundle.
const mode = process.env["NODE_ENV"] ?? "production";
const env = { ...loadEnv(mode, process.cwd(), ""), ...process.env };
const supabaseUrl =
  env["VITE_SUPABASE_URL"] || env["NEXT_PUBLIC_SUPABASE_URL"] || env["SUPABASE_URL"];
const supabaseKey =
  env["VITE_SUPABASE_PUBLISHABLE_KEY"] ||
  env["NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"] ||
  env["NEXT_PUBLIC_SUPABASE_ANON_KEY"] ||
  env["SUPABASE_PUBLISHABLE_KEY"] ||
  env["SUPABASE_ANON_KEY"];

const define: Record<string, string> = {};
if (supabaseUrl) {
  define["import.meta.env.VITE_SUPABASE_URL"] = JSON.stringify(supabaseUrl);
}
if (supabaseKey) {
  define["import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY"] = JSON.stringify(supabaseKey);
}

export default defineConfig({
  vite: { define },
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
});
