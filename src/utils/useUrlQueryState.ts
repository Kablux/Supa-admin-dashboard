import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";

/**
 * URL-backed page state (search, tabs, filters, pagination).
 *
 * The URL is the single source of truth, so a copied link reopens the page in
 * exactly the same view for another admin, and the browser's Back/Forward
 * buttons step through filter changes.
 *
 * - Every value read from the URL is validated against its spec; anything
 *   unknown or malformed (a hand-edited or stale link) falls back to the default
 *   instead of being sent to the API.
 * - Default and empty values are removed from the URL to keep links short.
 * - Query params not described by the spec are left untouched.
 */

export interface ParamSpec {
  /** Value used when the param is absent or invalid. Never written to the URL. */
  default?: string;
  /** Allowed values (enums). */
  values?: readonly string[];
  /** Custom check for free-form values (dates, numbers, text). */
  validate?: (value: string) => boolean;
}

export type QuerySpec<K extends string> = Record<K, ParamSpec>;

type PatchValue = string | number | boolean | null | undefined;

export interface UpdateOptions {
  /** Replace the current history entry instead of adding one (use for paging). */
  replace?: boolean;
}

const isValid = (spec: ParamSpec, value: string) => {
  if (spec.values && !spec.values.includes(value)) return false;
  if (spec.validate && !spec.validate(value)) return false;
  return true;
};

/** Reusable validators. */
export const validators = {
  isoDate: (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)),
  positiveInt: (v: string) => /^[1-9]\d{0,5}$/.test(v),
  text: (max = 100) => (v: string) => v.trim().length > 0 && v.length <= max,
};

/**
 * Status tabs are stored in the URL under the API's own field name (e.g. ?kyc_status=IN_REVIEW),
 * not as an opaque "tab". These helpers convert between a tab mapping
 * ({ all: "", approved: "APPROVED", ... }) and the URL value.
 */
export const tabMappingValues = (mapping: Record<string, string>) => Object.values(mapping).filter(Boolean);

/** The tab whose value matches `value`; the empty-value tab (usually "all") when nothing matches. */
export const tabForValue = <T extends Record<string, string>>(mapping: T, value: string): keyof T => {
  const entries = Object.entries(mapping);
  const match = entries.find(([, v]) => v && v === value) ?? entries.find(([, v]) => !v);
  return (match?.[0] ?? entries[0][0]) as keyof T;
};

/**
 * @param spec Describe each param once, outside the component, so its identity is stable.
 * @returns [values, update]: `values` are always valid strings ("" when unset);
 *          `update(patch)` sets several params in one navigation.
 */
export function useUrlQueryState<K extends string>(spec: QuerySpec<K>) {
  const [searchParams, setSearchParams] = useSearchParams();

  const values = useMemo(() => {
    const out = {} as Record<K, string>;
    (Object.keys(spec) as K[]).forEach((key) => {
      const raw = searchParams.get(key);
      const fallback = spec[key].default ?? "";
      out[key] = raw !== null && isValid(spec[key], raw) ? raw : fallback;
    });
    return out;
  }, [searchParams, spec]);

  const update = useCallback(
    (patch: Partial<Record<K, PatchValue>>, options: UpdateOptions = {}) => {
      const next = new URLSearchParams(searchParams);
      (Object.keys(patch) as K[]).forEach((key) => {
        const raw = patch[key];
        const value = raw === null || raw === undefined ? "" : String(raw).trim();
        const paramSpec = spec[key];
        // Drop empty, default and invalid values so links stay clean and valid.
        if (!value || value === paramSpec.default || !isValid(paramSpec, value)) next.delete(key);
        else next.set(key, value);
      });
      // Nothing changed: don't add a duplicate history entry.
      if (next.toString() === searchParams.toString()) return;
      setSearchParams(next, { replace: options.replace ?? false });
    },
    [searchParams, setSearchParams, spec],
  );

  return [values, update] as const;
}
