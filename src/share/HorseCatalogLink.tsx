import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";

function fold(value: string) {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

function hitPath(row: Record<string, unknown>): string {
  const id = [row.hipIndexId, row.hip_index_id, row.catalogPageId, row.catalog_page_id, row.hipId, row.hip_id, row.id]
    .map((value) => (typeof value === "string" ? value.trim() : ""))
    .find((value) => value && !/^https?:\/\//i.test(value));
  return id ? `/auction/catalog/hip/${encodeURIComponent(id)}` : "";
}

/** Shows a catalog-page link only when search finds this horse. A miss stays off the page. */
export default function HorseCatalogLink({ name, className }: { name: string; className?: string }) {
  const [href, setHref] = useState("");

  useEffect(() => {
    const trimmed = name.trim();
    setHref("");
    if (trimmed.length < 2) return;
    const controller = new AbortController();
    api
      .get<unknown>(`/api/search/catalog?q=${encodeURIComponent(trimmed)}`, { signal: controller.signal, background: true })
      .then((body) => {
        if (controller.signal.aborted) return;
        const root = body && typeof body === "object" ? (body as Record<string, unknown>) : null;
        const rows = Array.isArray(root?.results) ? root.results : [];
        const match = rows
          .map((row) => (row && typeof row === "object" ? (row as Record<string, unknown>) : null))
          .find((row) => row && fold(String(row.displayName ?? row.display_name ?? row.name ?? "")) === fold(trimmed));
        setHref(match ? hitPath(match) : "");
      })
      .catch(() => {
        if (!controller.signal.aborted) setHref("");
      });
    return () => controller.abort();
  }, [name]);

  if (!href) return null;
  return (
    <Link className={className} to={href}>
      Pedigree catalog page
    </Link>
  );
}
