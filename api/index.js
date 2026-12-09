import { del, list } from "@vercel/blob";
import { handleUpload } from "@vercel/blob/client";
import { createHmac, timingSafeEqual } from "node:crypto";

const HEADERS = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };
const MAX_UPLOAD_BYTES = 2 * 1024 * 1024 * 1024; // 2 GiB per archive

function send(res, status, data) {
  res.writeHead(status, HEADERS);
  res.end(JSON.stringify(data));
}
function equal(a, b) {
  const x = Buffer.from(String(a ?? ""));
  const y = Buffer.from(String(b ?? ""));
  return x.length === y.length && timingSafeEqual(x, y);
}
function sign(value) {
  return createHmac("sha256", process.env.ADMIN_PASSWORD || "").update(value).digest("base64url");
}
function makeToken(username) {
  const payload = Buffer.from(JSON.stringify({ sub: username, exp: Date.now() + 8 * 60 * 60 * 1000 })).toString("base64url");
  return `${payload}.${sign(payload)}`;
}
function verifyToken(token, username) {
  if (!token || !username || !process.env.ADMIN_PASSWORD) return false;
  const parts = String(token).split(".");
  if (parts.length !== 2 || !equal(parts[1], sign(parts[0]))) return false;
  try {
    const p = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8"));
    return equal(p.sub, process.env.ADMIN_USERNAME) && equal(username, process.env.ADMIN_USERNAME) && Number(p.exp) > Date.now();
  } catch { return false; }
}
function isAdmin(req) {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, "");
  return verifyToken(token, req.headers["x-admin-user"]);
}
async function readJson(req, limit = 1024 * 1024) {
  if (req.body && typeof req.body === "object") return req.body;
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (Buffer.byteLength(raw) > limit) throw new Error("Request too large");
  }
  return raw ? JSON.parse(raw) : {};
}
function cleanLabel(value) {
  const label = String(value || "").trim().toUpperCase();
  return /^DATA-[1-9][0-9]{0,3}$/.test(label) ? label : "";
}

export default async function handler(req, res) {
  try {
    const url = new URL(req.url, "https://local.invalid");
    if (req.method === "GET" && url.pathname === "/api/health") {
      return send(res, 200, { ok: true, app: "KITKAT SINGH Data Archive Manager" });
    }
    if (req.method === "POST" && url.pathname === "/api/login") {
      const body = await readJson(req);
      if (!process.env.ADMIN_USERNAME || !process.env.ADMIN_PASSWORD) return send(res, 503, { error: "Set ADMIN_USERNAME and ADMIN_PASSWORD in Vercel first" });
      if (!equal(body.username, process.env.ADMIN_USERNAME) || !equal(body.password, process.env.ADMIN_PASSWORD)) return send(res, 401, { error: "Username or password is incorrect" });
      return send(res, 200, { token: makeToken(process.env.ADMIN_USERNAME) });
    }

    // The Vercel Blob client-upload handshake is authenticated using clientPayload.
    if (req.method === "POST" && url.pathname === "/api/upload-token") {
      const body = await readJson(req);
      const result = await handleUpload({
        body,
        request: req,
        onBeforeGenerateToken: async (pathname, clientPayload) => {
          let info;
          try { info = JSON.parse(clientPayload || "{}"); } catch { throw new Error("Invalid upload session"); }
          if (!verifyToken(info.token, info.username)) throw new Error("Admin login expired. Sign in again.");
          const label = cleanLabel(info.label);
          if (!label || !String(pathname).startsWith(`datasets/${label}/`)) throw new Error("Invalid DATA folder");
          return {
            allowedContentTypes: ["application/zip", "application/x-zip-compressed", "application/octet-stream"],
            maximumSizeInBytes: MAX_UPLOAD_BYTES,
            addRandomSuffix: true,
            tokenPayload: JSON.stringify({ label })
          };
        },
        onUploadCompleted: async ({ blob, tokenPayload }) => {
          // Blob metadata is stored by Vercel; this callback is intentionally lightweight.
          console.log("Archive uploaded", blob.pathname, tokenPayload);
        }
      });
      return send(res, 200, result);
    }

    if (!isAdmin(req)) return send(res, 401, { error: "Admin login required. Please sign in again." });

    if (req.method === "GET" && url.pathname === "/api/files") {
      const result = await list({ prefix: "datasets/" });
      const files = result.blobs.map(b => ({ pathname: b.pathname, size: b.size, uploadedAt: b.uploadedAt }));
      files.sort((a,b) => String(b.uploadedAt).localeCompare(String(a.uploadedAt)));
      return send(res, 200, { files });
    }

    if (req.method === "DELETE" && url.pathname === "/api/files") {
      const body = await readJson(req);
      const pathname = String(body.pathname || "");
      if (!/^datasets\/DATA-[1-9][0-9]{0,3}\/[A-Za-z0-9._-]+$/.test(pathname)) return send(res, 400, { error: "Invalid archive path" });
      await del(pathname);
      return send(res, 200, { ok: true });
    }
    return send(res, 404, { error: "Route not found" });
  } catch (error) {
    console.error(error);
    return send(res, 400, { error: error?.message || "Request failed" });
  }
}
