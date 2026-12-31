# Contributing

Use Node.js 20 or 22+. From a clean checkout, run `npm test` and `npm run audit:oss`. The tests use a local HTTP fixture and require no account or dependencies.

Keep changes within the HTTP client, its command-line interface, and public documentation. Use synthetic test fixtures. Update both READMEs when changing the command interface. When intentionally adding a public file, review its contents and update the manifest in the scanner.

Describe the expected behavior, changes, and test results in your contribution. Use the process in [SECURITY.md](SECURITY.md) for sensitive reports.
