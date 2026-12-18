import starlight from "@astrojs/starlight";
import { defineConfig } from "astro/config";

const repository = process.env.GITHUB_REPOSITORY ?? "prajwalhaniya/billing-engine";
const branch = process.env.GITHUB_REF_NAME ?? "main";
const basePath = process.env.BASE_PATH ?? "/billing-engine";

function isPagePathWithoutTrailingSlash(pathname) {
    const isInsideBase = pathname === basePath || pathname.startsWith(`${basePath}/`);
    const segments = pathname.split("/").filter(Boolean);
    const lastSegment = segments.at(-1) ?? "";
    const isInternal = segments.some((segment) => segment.startsWith("_") || segment.startsWith("@"));
    return isInsideBase && !pathname.endsWith("/") && !lastSegment.includes(".") && !isInternal;
}

const redirectPagesToTrailingSlash = {
    name: "redirect-pages-to-trailing-slash",
    configureServer(server) {
        server.middlewares.use((request, response, next) => {
            const url = new URL(request.originalUrl ?? request.url ?? "/", "http://localhost");
            if (request.method !== "GET" || !isPagePathWithoutTrailingSlash(url.pathname)) {
                next();
                return;
            }
            response.statusCode = 301;
            response.setHeader("Location", `${url.pathname}/${url.search}`);
            response.end();
        });
    },
};

export default defineConfig({
    site: process.env.SITE_URL || "https://prajwalhaniya.github.io",
    base: basePath,
    vite: { plugins: [redirectPagesToTrailingSlash] },
    redirects: { "/api-reference": "/billing-engine/api/" },
    integrations: [
        starlight({
            title: "Billing Engine",
            description: "Self-hosted subscription and payment service for all of your software.",
            social: [{ icon: "github", label: "GitHub", href: `https://github.com/${repository}` }],
            editLink: { baseUrl: `https://github.com/${repository}/edit/${branch}/docs/` },
            lastUpdated: true,
            customCss: ["./src/styles/api-method-badges.css"],
            sidebar: [
                {
                    label: "Start",
                    items: ["overview", "installation", "configuration", "razorpay"],
                },
                {
                    label: "Use",
                    items: ["dashboard", "pricing-page"],
                },
                {
                    label: "Integrate",
                    items: ["integrate-your-application"],
                },
                {
                    label: "API reference",
                    items: [
                        "api",
                        { label: "Subscribers", items: [{ autogenerate: { directory: "api/subscribers" } }] },
                        { label: "Subscriptions", items: [{ autogenerate: { directory: "api/subscriptions" } }] },
                        { label: "Plans and payments", items: [{ autogenerate: { directory: "api/payments" } }] },
                        "api/callbacks",
                        "api/errors",
                        { label: "Other endpoints", collapsed: true, items: [{ autogenerate: { directory: "api/other" } }] },
                    ],
                },
                {
                    label: "Reference",
                    items: ["billing-rules", "security", "operations"],
                },
                {
                    label: "Extend",
                    items: ["add-payment-provider", "development", "library-mode", "about-these-docs"],
                },
            ],
        }),
    ],
});
