import path from "path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";

const HUB_URL = process.env.HUB_URL ?? "http://localhost:3005";

export default defineConfig({
    plugins: [react()],
    resolve: {
        alias: {
            "@": path.resolve(__dirname, "./src"),
        },
    },
    server: {
        proxy: {
            "/dashboard/api": HUB_URL,
            "/pay": HUB_URL,
            "/v1": HUB_URL,
        },
    },
});
