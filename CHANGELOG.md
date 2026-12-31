# Changelog

## 1.4.2

- Require explicit confirmation from health and account status endpoints.
- Limit streamed JSON response bodies to 5 MiB and validate credentials before sending request headers.
- Drop malformed article sections and keep only supported settings in the environment example.
- Align help and version output, update both quick-start guides, and keep the public audit rules generic.

## 1.4.1

- Establish the standalone public HTTP client with service, account, article and job queries.
- Add structured command results, stable exit codes, request deadlines and redirect rejection.
- Add bilingual documentation, a local image API example and offline tests.
- Add a strict file manifest and content checks to the Node 20 and 22 CI matrix.
