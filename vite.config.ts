import { fileURLToPath, URL } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig, loadEnv } from "vite";
import tsConfigPaths from "vite-tsconfig-paths";

// Never set ssr.external or resolve.external: the Worker has no runtime module resolution, so
// the build fails. Never add compression: hosting already compresses at the edge.
export default defineConfig(({ command, mode }) => {
  const cloudflareBuild = process.env.NITRO_PRESET === "cloudflare-module" || !process.env.VERCEL;
  // Load the private MDBList key for server code without exposing it as a client env variable.
  const env = loadEnv(mode, process.cwd(), "MDBLIST_");
  if (!process.env.MDBLIST_API_KEY && env.MDBLIST_API_KEY) {
    process.env.MDBLIST_API_KEY = env.MDBLIST_API_KEY;
  }

  // Local dev only: make git-ignored admin secrets available to server functions. Production
  // credentials should be configured as server-side Worker secrets, never baked into the build.
  if (command === "serve") {
    const localEnv = loadEnv(mode, process.cwd(), ["ADMIN_", "REELCAST_REACTIONS_SECRET"]);
    for (const [key, value] of Object.entries(localEnv)) {
      if (!process.env[key]) process.env[key] = value;
    }
  }

  return {
    plugins: [
      tailwindcss(),
      tsConfigPaths({ projects: ["./tsconfig.json"] }),
      tanstackStart({
        // Keep server-only code out of the client bundle.
        importProtection: {
          behavior: "error",
          client: { files: ["**/server/**"], specifiers: ["server-only"] },
        },
        // Use src/server.ts (our SSR error wrapper) as the server entry; nitro builds from it.
        server: { entry: "server" },
      }),
      // Build a Cloudflare Worker (override with NITRO_PRESET).
      ...(command === "build"
        ? [
            nitro({
              defaultPreset: cloudflareBuild ? "cloudflare-module" : "vercel",
              ...(cloudflareBuild
                ? { cloudflare: { wrangler: { name: "reelcast-therama-dev" } } }
                : {}),
            }),
          ]
        : []),
      viteReact(),
    ],
    resolve: {
      alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
      dedupe: [
        "react",
        "react-dom",
        "react/jsx-runtime",
        "react/jsx-dev-runtime",
        "@tanstack/react-query",
        "@tanstack/query-core",
      ],
    },
  };
});
