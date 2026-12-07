/** Allow only same-site relative paths. Falls back to /dashboard. */
export function safeRedirect(raw: string | null | undefined) {
  return raw && raw.startsWith("/") && !raw.startsWith("//") ? raw : "/dashboard";
}
