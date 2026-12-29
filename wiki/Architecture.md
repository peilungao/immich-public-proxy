# Architecture overview

## 1. Project structure

The gallery lives in app, shared code in shared and ingestion in upload-app.

## 2. High-level system diagram

```text
Browser -> gateway -> gallery or uploader -> Immich
                               |
                            receipts -> tag worker -> Immich
```

## 3. Core components

### Frontend

The [client](../blob/main/upload-app/src/client/upload.ts) captures the
guest name when a file enters the queue.

### Backend services

[Admission](../blob/main/upload-app/src/receive.ts) checks names for
whole and chunked transfers. The
[worker](../blob/main/upload-app/src/tag_worker.ts) checks share and
asset membership before tagging.

## 4. Data stores

Immich stores media. Each
[receipt](../blob/main/upload-app/src/receipts.ts) records the asset,
link ID, sanitized filename, uploader, time and result. Atomic rename
publishes the record before acknowledging the transfer.

## 5. External integrations

The worker uses Immich REST shared links, albums and bulk tag endpoints.

## 6. Deployment

See [Usage](Usage) for the separate processes and shared volume.

## 7. Security

Guest names are claims. Only the worker holds an API key. The paired
Immich server enforces attribution on the native endpoint. Stock servers
do not enforce this requirement when accessed directly.

## 8. Development and testing

Run `npm ci`, `npm run build`, `npm test` and `npm run lint` with Node 24.

## 9. Limitations

A crash between Immich storage and receipt publication can require a
repeat upload. The worker requires the link to remain uploadable.

## 10. Project identification

This fork builds on Immich Public Proxy 4.3.1 under AGPL-3.0.

## 11. Glossary

IPP means Immich Public Proxy. A receipt identifies one completed upload.
