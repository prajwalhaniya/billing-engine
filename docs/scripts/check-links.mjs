import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DIST_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../dist");
const BASE_PATH = (process.env.BASE_PATH ?? "/billing-engine").replace(/\/$/, "");
const ORIGIN = "https://docs.invalid";

async function main() {
    const htmlFiles = await listHtmlFiles(DIST_DIR);
    const idsByFile = new Map();
    const brokenLinks = [];

    for (const htmlFile of htmlFiles) {
        const pageUrl = new URL(`${BASE_PATH}/${pagePathOf(htmlFile)}`, ORIGIN);
        const html = await readFile(htmlFile, "utf8");

        for (const [, href] of html.matchAll(/<a\b[^>]*\shref="([^"]+)"/g)) {
            const target = new URL(href.replaceAll("&amp;", "&"), pageUrl);
            const isInternalPage = target.origin === ORIGIN && !/\.[a-z0-9]+$/i.test(target.pathname);
            if (!isInternalPage) {
                continue;
            }
            const problem = await findProblem(target, idsByFile);
            if (problem) {
                brokenLinks.push(`${path.relative(DIST_DIR, htmlFile)}: ${href} (${problem})`);
            }
        }
    }

    if (brokenLinks.length > 0) {
        console.error(`Found ${brokenLinks.length} broken links:\n  ${brokenLinks.join("\n  ")}`);
        process.exitCode = 1;
        return;
    }
    console.log(`Checked the links of ${htmlFiles.length} pages. No broken links.`);
}

async function findProblem(target, idsByFile) {
    if (!target.pathname.startsWith(`${BASE_PATH}/`)) {
        return `outside the base path ${BASE_PATH}`;
    }
    const relativePath = decodeURIComponent(target.pathname.slice(BASE_PATH.length + 1));
    const htmlFile = path.join(DIST_DIR, relativePath, "index.html");
    if (!existsSync(htmlFile)) {
        return "page not found";
    }

    const anchor = decodeURIComponent(target.hash.slice(1));
    if (!anchor) {
        return null;
    }
    if (!idsByFile.has(htmlFile)) {
        const html = await readFile(htmlFile, "utf8");
        idsByFile.set(htmlFile, new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1])));
    }
    return idsByFile.get(htmlFile).has(anchor) ? null : `no heading #${anchor}`;
}

function pagePathOf(htmlFile) {
    const relative = path.relative(DIST_DIR, htmlFile).split(path.sep).join("/");
    return relative.endsWith("index.html") ? relative.slice(0, -"index.html".length) : relative;
}

async function listHtmlFiles(directory) {
    const entries = await readdir(directory, { withFileTypes: true });
    const nested = await Promise.all(
        entries.map((entry) => {
            const entryPath = path.join(directory, entry.name);
            if (entry.isDirectory()) {
                return listHtmlFiles(entryPath);
            }
            return entry.name.endsWith(".html") ? [entryPath] : [];
        }),
    );
    return nested.flat();
}

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
