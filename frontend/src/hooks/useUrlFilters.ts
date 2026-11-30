import { useCallback, useEffect, useState } from "react";

export interface FilterState {
  search: string;
  priority: string;
  assignee: string;
}

function readFiltersFromUrl(): FilterState {
  const params = new URLSearchParams(window.location.search);
  return {
    search: params.get("q") || "",
    priority: params.get("priority") || "",
    assignee: params.get("assignee") || "",
  };
}

export function useUrlFilters() {
  const [filters, setFilters] = useState<FilterState>(() => readFiltersFromUrl());

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);

    if (filters.search.trim()) {
      params.set("q", filters.search);
    } else {
      params.delete("q");
    }

    if (filters.priority) {
      params.set("priority", filters.priority);
    } else {
      params.delete("priority");
    }

    if (filters.assignee) {
      params.set("assignee", filters.assignee);
    } else {
      params.delete("assignee");
    }

    const queryString = params.toString();
    const newUrl = `${window.location.pathname}${queryString ? `?${queryString}` : ""}${window.location.hash}`;
    window.history.replaceState(null, "", newUrl);
  }, [filters]);

  useEffect(() => {
    const onPopState = () => {
      setFilters(readFiltersFromUrl());
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const updateFilter = useCallback(<K extends keyof FilterState>(key: K, value: FilterState[K]) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
  }, []);

  const clearFilters = useCallback(() => {
    setFilters({ search: "", priority: "", assignee: "" });
  }, []);

  return { filters, updateFilter, clearFilters };
}
