# KITKAT SINGH — Data Archive Manager (V2)

This is a GitHub/Vercel starter for an **admin-only ZIP archive manager**. It supports separate folders such as `DATA-1`, `DATA-2`, `DATA-3`, and multipart browser uploads of ZIP files up to 2 GiB each. Files are stored as **private** Vercel Blob objects.

## Important scope

- This version stores ZIP archives separately and lists/deletes them. It does **not** extract ZIPs or index their contents.
- It does not provide bulk lookup of private people's phone numbers, identity details, or other personal data.
- Use only data you own or are authorized to store.
- 1–2 GB upload success depends on network reliability, Vercel Blob account limits, available storage, and billing. Check current pricing/quotas before uploading large archives.
- This is a storage manager starter, not a production data-search engine. A later search system for permitted, non-sensitive data needs a separate extraction/indexing pipeline and database.

## Deploy

1. Extract this ZIP and upload the `kitkat_json_manager` folder contents to a new GitHub repository.
2. Import that repository into Vercel.
3. In the Vercel project, open **Storage → Create Database → Blob**. Choose **Private** access and connect the store to this project. Vercel adds `BLOB_READ_WRITE_TOKEN` automatically.
4. In **Settings → Environment Variables**, add:
   - `ADMIN_USERNAME` — choose your own admin username.
   - `ADMIN_PASSWORD` — choose a long, unique password. Do not share it.
5. Redeploy after adding the variables.
6. Open the deployed website and sign in. Select DATA 1, DATA 2, etc., choose a `.zip`, and upload.

## Upload implementation

Large files use the Vercel Blob client upload flow with `multipart: true`, so the file travels from the browser directly to Blob storage instead of through the Vercel Function request body. The upload handshake checks an expiring admin token. The starter sets a 2 GiB per-file cap; change it only after reviewing storage limits and costs.

## Files

- `index.html` — mobile-friendly admin panel
- `api/index.js` — login, authenticated listing/deletion, and secure Blob upload handshake
- `vercel.json` — API routing
- `.env.example` — environment variable names
- `package.json` — Blob SDK dependency

Never commit real passwords or Blob tokens to GitHub.
