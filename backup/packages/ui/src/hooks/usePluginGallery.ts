import { useCallback, useEffect, useRef, useState } from "react";
import type { PiGalleryQuery, PiGallerySearchResult } from "@ling/services";
import { useServices } from "./useServices.js";

export type GalleryFilters = Pick<PiGalleryQuery, "type" | "sort">;

export function usePluginGallery(active: boolean, query: string, { type, sort }: GalleryFilters) {
  const { piPackagesService } = useServices();
  const [result, setResult] = useState<PiGallerySearchResult>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const cursor = useRef({ page: 1, pending: false, disposed: false });

  const load = useCallback(async () => {
    const request = cursor.current;
    if (!active || !piPackagesService || request.pending || request.disposed) return;
    request.pending = true;
    const page = request.page;
    setLoading(true);
    setError(false);
    try {
      const data = await piPackagesService.searchGallery({ query, type, sort, page });
      // 切换条件后，旧分页响应不能混入新目录。
      if (request.disposed) return;
      request.page++;
      setResult((previous) => {
        if (!previous || page === 1) return data;
        const seen = new Set(previous.packages.map((pkg) => pkg.name));
        return {
          ...data,
          packages: [...previous.packages, ...data.packages.filter((pkg) => !seen.has(pkg.name))],
        };
      });
    } catch {
      if (!request.disposed) setError(true);
    } finally {
      request.pending = false;
      if (!request.disposed) setLoading(false);
    }
  }, [active, piPackagesService, query, sort, type]);

  useEffect(() => {
    const current = { page: 1, pending: false, disposed: false };
    cursor.current = current;
    setResult(undefined);
    void load();
    return () => {
      current.disposed = true;
    };
  }, [load]);

  return { result, loading, error, load };
}
