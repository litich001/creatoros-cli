#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { request, PublicError } from "../src/client.mjs";
import { formatResult } from "../src/results.mjs";

const { name, version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const versionHeader = `${name} ${version}`;
const commands = new Map([
  ["status", { path: "/api/health", public: true }],
  ["auth status", { path: "/api/auth/me" }],
  ["articles list", { path: "/api/articles" }],
  ["articles get", { path: "/api/articles/" }],
  ["jobs get", { path: "/api/article-jobs/" }],
]);
const help = `${versionHeader}

Usage: creatoros <command> [--json] [--url <origin>]

  status                    Check the public health endpoint
  auth status               Check whether your credential is accepted
  articles list             List articles available to your account
  articles get <slug>       Read an article by slug
  jobs get <id>             Read the status of an existing article job
  --version, -v             Print the installed version
  --help, -h                Show this help
`;

let json = process.argv.includes("--json");
try {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      json: { type: "boolean" },
      url: { type: "string" },
      help: { type: "boolean", short: "h" },
      version: { type: "boolean", short: "v" },
    },
  });
  json = Boolean(values.json);
  let data;
  let command;
  if (values.version) {
    command = "version";
    data = { version };
  } else if (values.help || !positionals.length || positionals.join(" ") === "help") {
    command = "help";
    data = { help };
  } else {
    command = positionals[0] === "status" ? "status" : positionals.slice(0, 2).join(" ");
    const spec = commands.get(command);
    const args = positionals.slice(command.split(" ").length);
    const needsID = spec?.path.endsWith("/");
    if (!spec || args.length !== Number(needsID) || (needsID && !/^[\p{L}\p{N}][\p{L}\p{N}._~-]{0,199}$/u.test(args[0]))) {
      throw new PublicError("USAGE", "Invalid command or identifier. Run creatoros --help.", 2);
    }
    const result = await request(spec.path + (needsID ? encodeURIComponent(args[0]) : ""), {
      origin: values.url,
      authenticated: !spec.public,
    });
    data = formatResult(command, result);
  }
  const output = json ? JSON.stringify({ ok: true, command, data })
    : command === "help" ? help.trimEnd()
    : command === "version" ? versionHeader
    : JSON.stringify(data, null, 2);
  process.stdout.write(`${output}\n`);
} catch (error) {
  const failure = error instanceof PublicError ? error
    : error.code?.startsWith("ERR_PARSE_ARGS")
      ? new PublicError("USAGE", "Invalid arguments. Run creatoros --help.", 2)
      : new PublicError("CLIENT_ERROR", "The client could not complete the request.");
  if (json) process.stdout.write(`${JSON.stringify({ ok: false, error: { code: failure.code, message: failure.message } })}\n`);
  else process.stderr.write(`${failure.code}: ${failure.message}\n`);
  process.exitCode = failure.exitCode;
}
