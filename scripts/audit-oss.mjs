import { lstatSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const manifest = new Set([
  ".github/workflows/ci.yml", ".gitignore", "CHANGELOG.md", "CONTRIBUTING.md",
  "LICENSE", "README.en.md", "README.md", "SECURITY.md", "bin/creatoros.mjs",
  "docs/http.md", "examples/creatoros.env.example", "package.json",
  "scripts/audit-oss.mjs", "src/client.mjs", "src/results.mjs", "test/cli.test.mjs",
]);
const dirs = new Set([...manifest].flatMap((file) => {
  const parts = file.split("/");
  return parts.slice(1).map((_, i) => parts.slice(0, i + 1).join("/"));
}));
const signatures = [
  ["local-drive", /(?:\b[A-Z]:[\\/]+Users[\\/]+|\/Users\/)/i],
  ["email", /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/],
  ["non-loopback-ipv4", /\b(?!127\.)(?:\d{1,3}\.){3}\d{1,3}\b/],
  ["private-key", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ["secret-format", /\b(?:gh[pousr]_[a-z0-9]{20,}|github_pat_[a-z0-9_]{20,}|sk-[a-z0-9_-]{16,}|eyJ[a-z0-9_-]+\.[a-z0-9_-]+\.[a-z0-9_-]+)\b/i],
];
const seen = new Set();
const issues = [];

function scan(folder = "") {
  for (const entry of readdirSync(path.join(root, folder), { withFileTypes: true })) {
    const file = folder ? `${folder}/${entry.name}` : entry.name;
    if (file === ".git" && entry.isDirectory() && !entry.isSymbolicLink()) continue;
    if (entry.isDirectory() && dirs.has(file)) {
      scan(file);
      continue;
    }
    if (!entry.isFile() || !manifest.has(file)) {
      issues.push({ file, rule: "outside-manifest" });
      continue;
    }
    seen.add(file);
    const diskPath = path.join(root, file);
    if (lstatSync(diskPath).size > 128 * 1024) {
      issues.push({ file, rule: "oversized" });
      continue;
    }
    try {
      const content = new TextDecoder("utf-8", { fatal: true }).decode(readFileSync(diskPath));
      if (content.includes("\0")) issues.push({ file, rule: "binary" });
      for (const [rule, pattern] of signatures) {
        if (pattern.test(content)) issues.push({ file, rule });
      }
      if (/^(?:bin|src)\//.test(file) && /node:child_process/.test(content)) {
        issues.push({ file, rule: "runtime-subprocess" });
      }
    } catch {
      issues.push({ file, rule: "invalid-text" });
    }
  }
}

scan();
for (const file of manifest) {
  if (!seen.has(file)) issues.push({ file, rule: "missing" });
}
process.stdout.write(`${JSON.stringify({ files: seen.size, hits: issues.length, issues }, null, 2)}\n`);
process.exitCode = Number(issues.length > 0);
