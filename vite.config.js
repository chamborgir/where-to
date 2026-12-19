import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";
// https://vite.dev/config/

const localApi = () => ({
    name: "local-api",
    configureServer(server) {
        Object.assign(
            process.env,
            loadEnv(server.config.mode, process.cwd(), ""),
        );
        server.middlewares.use("/api/suggest", async (req, res) => {
            let raw = "";
            for await (const c of req) raw += c;
            req.body = raw ? JSON.parse(raw) : {};
            res.status = (c) => {
                res.statusCode = c;
                return res;
            };
            res.json = (o) => {
                res.setHeader("content-type", "application/json");
                res.end(JSON.stringify(o));
            };
            const { default: handler } =
                await server.ssrLoadModule("/api/suggest.js");
            await handler(req, res);
        });
    },
});

export default defineConfig({
    plugins: [react(), localApi()],
});
