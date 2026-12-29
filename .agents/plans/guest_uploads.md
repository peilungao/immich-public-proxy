# Attribute guest photos without renaming them

## Purpose and progress

Visitors must supply a name before sharing. Owners find their submissions under Uploads in Immich.

- [x] 2026-12-29 22:50 UTC. Confirm Immich 3.3.3 and fork IPP 4.3.1.
- [x] 2026-12-29 22:55 UTC. Validate names and preserve safe filenames.
- [x] 2026-12-29 23:00 UTC. Verify queued tagging and deployment.

## Context and discoveries

Both request types pass through createUploadAdmission in upload-app/src/receive.ts. The existing notification runs after the response and cannot guarantee delivery. Immich returns a single asset ID even for duplicates.

## Decision log and milestones

First validate the name in the browser and on the server. Keep the original safe basename including commas. Then persist a receipt before acknowledging either upload path. A private worker checks share membership before using the owner key to attach an additive tag. A persisted receipt is a small JSON file describing one uploaded asset.

## Concrete steps and validation

From the repository root run npm ci, npm run build, npm test and npm run lint. Verify missing names return 400 and a named duplicate attaches another tag without changing the original. Start the built upload server with node upload-app/dist/index.js and run node upload-app/dist/tag_worker.js with the same queue directory and an isolated API key.

## Interfaces and recovery

Use Node filesystem operations for atomic receipt publication. Use Immich REST for share lookup and tag upsert. Keep failed receipts for inspection. Reprocessing a receipt repeats idempotent tag operations. Disable the upload route before rolling back binaries.

## Outcomes and retrospective

All 389 tests passed. The public proxy rejected anonymous uploads and retained attribution on duplicate uploads. Both a small PNG and a two-part PNG matched the submitted bytes. The test share was removed.

Revision note. Live validation confirmed the queue design and the need to restrict shares to the configured owner.
