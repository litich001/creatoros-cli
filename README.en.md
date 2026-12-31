# Creator OS CLI

[简体中文](README.md)

A lightweight Creator OS HTTP client for AI agents and terminals. Check service and account access, read articles, and look up existing writing jobs from scripts or automation.

Visit [Creator OS](https://creatoros.com.cn/) for the full suite of 25 writers, Autopilot, and WeChat publishing layout templates.

## Quick start

Use Node.js 20 or 22+. Run these commands from the checkout. Both commands below require no credential.

```sh
node bin/creatoros.mjs --version
node bin/creatoros.mjs status --json
```

Run `npm link` from the checkout to register the `creatoros` command. Inject an authorized API key or access token from your secret manager. See the [environment example](examples/creatoros.env.example) for variable names.

```sh
creatoros auth status --json
creatoros articles list --json
creatoros articles get example-article --json
creatoros jobs get example-job --json
```

`CREATOROS_URL` defaults to the product site. Use `--url` for a different trusted HTTPS origin or a loopback HTTP origin during local testing. An API key takes precedence over an access token. Credentials must contain only visible ASCII characters, without spaces. The public health check omits authorization headers.

## Agent integration

With `--json`, stdout contains one JSON line. Success includes `ok`, `command`, and `data`. Failure includes `ok`, `error.code`, and `error.message`. Exit codes are 0 for success, 1 for request or response failure, 2 for invalid arguments or configuration, and 3 for authentication or access errors. Each request has a 10-second timeout and a 5 MiB limit on the decompressed response body.

See the [HTTP interface](docs/http.md) for request mappings and environment variables. See the [contribution guide](CONTRIBUTING.md) and [security policy](SECURITY.md) for project workflows.
