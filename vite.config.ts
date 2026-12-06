import { defineConfig, loadEnv, type Plugin, type ViteDevServer } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

/**
 * Local dev only: serve the Vercel functions in /api from the Vite dev server,
 * so `npm run dev` runs the whole app (frontend + API) with no Vercel login.
 * In production, Vercel runs /api/*.ts as serverless functions itself.
 */
function devApi(): Plugin {
  return {
    name: "dev-api",
    configureServer(server: ViteDevServer) {
      server.middlewares.use("/api", async (req, res, next) => {
        const name = (req.url || "").split("?")[0].replace(/^\//, "").replace(/\/$/, "");
        if (!/^[a-z-]+$/.test(name)) return next();
        try {
          const mod = await server.ssrLoadModule(`/api/${name}.ts`);
          let raw = "";
          for await (const chunk of req) raw += chunk;
          const vreq = Object.assign(req, { body: raw || undefined, query: {} });
          const vres = Object.assign(res, {
            status(code: number) { res.statusCode = code; return vres; },
            json(data: unknown) { res.setHeader("content-type", "application/json"); res.end(JSON.stringify(data)); return vres; },
          });
          await mod.default(vreq, vres);
        } catch (err) {
          console.error(`[dev-api] /api/${name}`, err);
          res.statusCode = 500;
          res.setHeader("content-type", "application/json");
          res.end(JSON.stringify({ error: { code: "dev_error", message: String(err) } }));
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  // make .env values (GROQ_API_KEY, ...) visible to the dev API, never to the browser bundle
  Object.assign(process.env, loadEnv(mode, process.cwd(), ""));
  return {
    plugins: [react(), tailwindcss(), devApi()],
    optimizeDeps: { include: ["pdfjs-dist"] },
    build: { chunkSizeWarningLimit: 1500 },
  };
});
