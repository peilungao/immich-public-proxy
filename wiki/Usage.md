# Guest tagging

## Configure the fork

Use Node 24. Run `npm ci` and `npm run build` from the checkout root.
Start the gallery and upload applications in separate processes using
`node app/dist/index.js` and `node upload-app/dist/index.js`.
Set distinct ports with `IPP_PORT` if both run on one host.
Forward the complete /upload/ path to the upload service.

### Environment

Set IMMICH_URL to the internal Immich origin for all three processes.
Set PUBLIC_BASE_URL to the external gallery origin for the web processes.
Set IPP_OWNER_ID to the sharing account UUID on both web processes.

Mount a private writable directory with a done subdirectory on both the
upload service and the worker. Run both under the same unprivileged UID.
Set IPP_TAG_QUEUE to the absolute directory path on those two processes.
Keep ipp.upload.askName enabled. Without IPP_TAG_QUEUE the upstream
optional attribution behavior remains active.

Run exactly one `node upload-app/dist/tag_worker.js` with IMMICH_API_KEY
for the same owner. Grant sharedLink.read, album.read, tag.create and
tag.asset. Never provide this key to the gallery or uploader.

## Share an album

Enable uploads on an Immich link and replace its origin with the proxy
origin. Keep the full path. A visitor must enter a name before picking
files. Names are self-reported. The paired Immich fork also enforces names
on native links.
It acknowledges receipt with X-Immich-Guest-Recorded so the proxy skips
a second queue write. IPP forwards a name for private tagging. Its upload
form makes no photographer claim.

### Verify operation

Look for Uploads, then the album name, then the guest name in Immich.
Individual links use the link UUID. Albums with identical names share
a tag path. Renaming an album changes the grouping for future uploads.
Duplicate files keep their existing names and gain additional tags.

### Handle pending receipts

Inspect worker errors if JSON files remain pending. Check permissions,
share status and asset membership. Retries run every five seconds at
first and back off to five minutes. Completed receipts remain in done.
Protect these records as personal information. A failed receipt write
after Immich accepts a file returns an error. Repeat the upload to
record the name.
