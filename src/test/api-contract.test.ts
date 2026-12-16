// Every server route in src/routes/api must be described in openapi.yaml (see CLAUDE.md, "API contract").
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(__dirname, "..", "..");
const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"];

function routeFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return routeFiles(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

function served(): string[] {
  return routeFiles(join(root, "src", "routes", "api")).flatMap((file) => {
    const source = readFileSync(file, "utf8");
    const path = /createFileRoute\("([^"]+)"\)/.exec(source)?.[1];
    if (!path) throw new Error(`${relative(root, file)} has no createFileRoute("...")`);
    const handlers = /handlers:\s*\{([\s\S]*)\}/.exec(source)?.[1] ?? "";
    const methods = METHODS.filter((m) => new RegExp(`\\b${m}\\s*:`).test(handlers));
    if (!methods.length) throw new Error(`${relative(root, file)} declares no handler`);
    return methods.map((m) => `${m.toLowerCase()} ${path.replace(/\$(\w+)/g, "{$1}")}`);
  });
}

function documented(): string[] {
  const out: string[] = [];
  let path = "";
  for (const line of readFileSync(join(root, "openapi.yaml"), "utf8").split("\n")) {
    if (/^\S/.test(line)) path = "";
    const p = /^ {2}(\/\S*):\s*$/.exec(line);
    if (p?.[1]) path = p[1];
    const m = /^ {4}(get|post|put|patch|delete):/.exec(line);
    if (m?.[1] && path) out.push(`${m[1]} ${path}`);
  }
  return out;
}

describe("API contract (openapi.yaml)", () => {
  it("describes every server route in src/routes/api", () => {
    const docs = new Set(documented());
    expect(served().filter((r) => !docs.has(r))).toEqual([]);
  });

  it("lists no route that src/routes/api does not serve", () => {
    const routes = new Set(served());
    expect(documented().filter((r) => !routes.has(r))).toEqual([]);
  });
});
