import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
const files = readdirSync("dist", { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile() && f.name !== "sw.js")
  .map((f) => (f.parentPath + "/" + f.name).replaceAll("\\", "/").slice(4));
const hash = createHash("sha256");
for (const path of files) hash.update(path).update(readFileSync("dist" + path));
const source = readFileSync("worker.js", "utf8");
const version = "rosales-" + hash.update(source).digest("hex").slice(0, 16);
writeFileSync(
  "dist/sw.js",
  "const version=" +
    JSON.stringify(version) +
    ",files=" +
    JSON.stringify(files) +
    ";\n" +
    source,
);
if (
  process.env.VERCEL_ENV === "production" &&
  (!process.env.VITE_PUBLIC_SUPABASE_URL ||
    !process.env.VITE_PUBLIC_SUPABASE_PUBLISHABLE_KEY)
)
  throw Error("Falta configurar Supabase para producción");
writeFileSync("dist/version.txt", process.env.VERCEL_GIT_COMMIT_SHA || "local");
