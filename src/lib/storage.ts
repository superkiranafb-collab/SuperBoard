// Neon Object Storage — files live in the branch-scoped, private `uploads`
// bucket and branch together with the Postgres rows that reference them.
// Credentials come from the injected AWS_* env vars (neon deploy / env pull).
import { Files } from "files-sdk";
import { neon } from "files-sdk/neon";

export const UPLOADS_PREFIX = "docs/";
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // stay under Vercel's 4.5MB body cap

let _files: Files | null = null;
/** Lazily created so a missing AWS_* env fails at request time, not import time. */
export function getFiles() {
  if (!_files) _files = new Files({ adapter: neon({ bucket: "uploads" }) });
  return _files;
}

export function sanitizeUploadName(name: string) {
  const clean = name
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(-80);
  return clean || "file";
}

export function uploadKey(name: string) {
  return `${UPLOADS_PREFIX}${Date.now()}-${sanitizeUploadName(name)}`;
}
