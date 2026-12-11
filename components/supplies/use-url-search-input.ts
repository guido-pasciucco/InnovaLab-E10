"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { filterHref, type SearchParamsRecord } from "@/lib/pagination";

export const SEARCH_DEBOUNCE_MS = 250;

type UrlSearchInputOptions = {
  // `q` as the server rendered it from the URL.
  q: string;
  // A filter that clears the search when it changes (the active tab).
  filterKey: string;
  // The rendered page. A page change the input did not cause is an external
  // navigation, like back/forward.
  page: number;
  searchParams: SearchParamsRecord;
  basePath: string;
};

// A search box whose filter lives in the URL `q`. The input owns the text being
// typed; the URL owns the filter applied. One navigation per pause in typing,
// and a server render that echoes an older `q` never overwrites newer text.
export function useUrlSearchInput({
  q,
  filterKey,
  page,
  searchParams,
  basePath,
}: UrlSearchInputOptions) {
  const router = useRouter();
  const [searchText, setSearchText] = useState(q);
  // Values this input wrote to the URL whose render has not arrived yet, oldest
  // first. Only real navigations enter: a keystroke superseded within the
  // debounce never does, so no entry is left waiting for an echo.
  const pending = useRef<string[]>([]);
  // The `q` the URL holds, or will hold once the last navigation lands.
  const requested = useRef(q);
  const latestParams = useRef(searchParams);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastFilterKey = useRef(filterKey);

  useEffect(() => {
    latestParams.current = searchParams;
  }, [searchParams]);

  // A newer navigation wins over a search still waiting for its debounce or
  // its echo. Refs only, so it is stable across renders.
  const cancelPendingSearch = useCallback(() => {
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    pending.current = [];
  }, []);

  useEffect(() => {
    const filterChanged = lastFilterKey.current !== filterKey;
    lastFilterKey.current = filterKey;
    if (!filterChanged) {
      const index = pending.current.indexOf(q);
      if (index !== -1) {
        // Our own navigation rendered back. Values pushed before it can only
        // arrive as stale echoes now, so they go with it.
        pending.current = pending.current.slice(index + 1);
        return;
      }
    }
    // A tab switch or an external navigation (back/forward, shared link,
    // prev/next): the URL is the truth and the box follows it.
    cancelPendingSearch();
    requested.current = q;
    setSearchText(q);
  }, [q, filterKey, page, cancelPendingSearch]);

  useEffect(() => cancelPendingSearch, [cancelPendingSearch]);

  const onSearchChange = (value: string) => {
    setSearchText(value);
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    // Typing back to the applied search needs no navigation and no echo.
    if (value === requested.current) return;
    const scheduledFilterKey = filterKey;
    timer.current = setTimeout(() => {
      timer.current = null;
      if (scheduledFilterKey !== lastFilterKey.current) return;
      requested.current = value;
      pending.current.push(value);
      router.replace(filterHref(basePath, latestParams.current, { q: value || undefined }), {
        scroll: false,
      });
    }, SEARCH_DEBOUNCE_MS);
  };

  // For links that navigate to a URL without `q` (the tabs): the box empties
  // now, even when that URL is the one already rendered.
  const clearSearch = useCallback(() => {
    cancelPendingSearch();
    requested.current = "";
    setSearchText("");
  }, [cancelPendingSearch]);

  return { searchText, onSearchChange, clearSearch };
}
