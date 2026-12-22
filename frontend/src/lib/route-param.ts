"use client";

import { usePathname } from "next/navigation";

/**
 * Reads a dynamic route value (e.g. the id in /customers/<id>/) from the browser URL.
 *
 * The production site is a static export: every dynamic route is pre-rendered once with the placeholder
 * value "_" and the web server rewrites /customers/<anything>/ to that page (see .github/deploy/htaccess.tmpl).
 * Next's own `params` would therefore always say "_", so the real value is taken from the pathname instead.
 * `parent` is the literal path segment that comes right before the value ("customers", "orders", ...).
 */
export function useRouteParam(parent: string): string {
  const segments = usePathname().split("/").filter(Boolean);
  const i = segments.indexOf(parent);
  const raw = i >= 0 ? (segments[i + 1] ?? "") : "";
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}
