/**
 * Automatic table grouping for the navigation sidebar.
 *
 * Large schemas name tables by domain prefix - `AccountingVoucher`,
 * `AccountingJournalEntry`, `CrmContact`, `HrmPayroll` - which turns the flat
 * sidebar into hundreds of alphabetically interleaved entries. This module
 * derives those domains from the names themselves.
 *
 * Everything here is evidence-based. There is no built-in list of prefixes,
 * acronyms or domain vocabulary, because any such list would encode one
 * project's conventions and be wrong for the next. A group exists only because
 * several tables in *this* schema were observed to share a leading word, and
 * its label is the word those tables actually use. Nothing is inferred about
 * what a name means.
 *
 * The logic is pure and framework-free: it takes table names and returns
 * groups. Rendering, persistence and configuration live elsewhere.
 */

export interface StudioTableGroup<T = string> {
  /** Stable identity for React keys and persisted expansion state. */
  id: string;
  /**
   * The shared leading word, formatted for display.
   *
   * Taken verbatim from the table names, so a schema written `HRMEmployee`
   * yields `HRM` and one written `HrmEmployee` yields `Hrm`. Studio does not
   * decide which is "correct".
   */
  label: string;
  items: T[];
  /**
   * True for the fallback group holding tables with no shared prefix.
   * It sorts last and is never presented as a domain.
   */
  isOther: boolean;
}

/**
 * How many tables must share a leading word before it is treated as a group.
 *
 * Two is the floor that makes the concept meaningful: a "group" of one is just
 * an indented table behind an extra click. This is an internal heuristic, not a
 * setting - the feature is enabled by a single boolean and tunes itself.
 */
const MIN_GROUP_SIZE = 2;

export const STUDIO_OTHER_GROUP_LABEL = "Other";
export const STUDIO_OTHER_GROUP_ID = "group:__other__";

/**
 * Splits a table name into words.
 *
 * Handles the naming styles that appear in real schemas: PascalCase and
 * camelCase (`AccountingJournalEntry`), snake_case (`prisma_migrations`),
 * kebab-case, and the leading underscore Prisma puts on implicit relation
 * tables (`_ProductToCategory`). Consecutive capitals stay together so
 * `CRMContact` yields `CRM`, not `C`, `R`, `M` - the schema's own casing is
 * preserved rather than reinterpreted.
 */
export function tokenizeStudioTableName(tableName: string): string[] {
  const withoutLeadingSeparators = tableName.replace(/^[_\-\s]+/, "");

  return withoutLeadingSeparators
    .split(/[_\-\s]+/)
    .flatMap((segment) =>
      segment
        // Boundary between a run of capitals and a following capitalised word,
        // e.g. `CRMContact` -> `CRM` + `Contact`.
        .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
        // Boundary between lower/digit and an upper, e.g. `crmContact`.
        .replace(/([a-z\d])([A-Z])/g, "$1 $2")
        .split(" "),
    )
    .filter((token) => token.length > 0);
}

/**
 * Formats a detected prefix for display without reinterpreting it.
 *
 * A token that already contains capitals is shown exactly as the schema wrote
 * it, so `HRM`, `IoT` and `McDonald` survive untouched. A wholly lower-case
 * token - which only happens with snake_case or all-lower names - gets its
 * first letter capitalised, a typographic convention for a heading that adds
 * no meaning the name did not already carry.
 */
function formatGroupLabel(token: string): string {
  if (/[A-Z]/.test(token)) {
    return token;
  }

  return token.charAt(0).toUpperCase() + token.slice(1);
}

export interface GroupStudioTablesArgs<T> {
  items: readonly T[];
  /** Extracts the name to analyse. */
  getName: (item: T) => string;
}

/**
 * Groups tables by the leading word they share.
 *
 * Every input appears in exactly one group: a name whose prefix is not shared
 * by enough siblings falls into `Other` rather than being hidden. Input order
 * is preserved within each group, so a pre-sorted list stays sorted. Groups are
 * ordered alphabetically with `Other` pinned last.
 *
 * Returns an empty array when the schema has no repeated prefixes at all. Every
 * table would otherwise land in a single `Other` group, which is a flat list
 * wearing a header - so the caller renders its normal flat list instead.
 */
export function groupStudioTables<T>(
  args: GroupStudioTablesArgs<T>,
): StudioTableGroup<T>[] {
  const { items, getName } = args;

  // First pass: bucket by candidate prefix, so group sizes are known before
  // deciding which candidates are real groups.
  const byPrefix = new Map<string, { token: string; items: T[] }>();
  const withoutPrefix: T[] = [];

  for (const item of items) {
    const [token] = tokenizeStudioTableName(getName(item));

    if (!token) {
      withoutPrefix.push(item);
      continue;
    }

    // Matching is case-insensitive so `crm_call` and `CrmContact` group
    // together, but the label uses the casing actually found in the schema.
    const key = token.toLowerCase();
    const bucket = byPrefix.get(key);

    if (bucket) {
      bucket.items.push(item);
      continue;
    }

    byPrefix.set(key, { token, items: [item] });
  }

  const groups: StudioTableGroup<T>[] = [];
  const otherItems: T[] = [...withoutPrefix];

  for (const [key, bucket] of byPrefix) {
    if (bucket.items.length < MIN_GROUP_SIZE) {
      otherItems.push(...bucket.items);
      continue;
    }

    groups.push({
      id: `group:${key}`,
      label: formatGroupLabel(bucket.token),
      items: bucket.items,
      isOther: false,
    });
  }

  if (groups.length === 0) {
    return [];
  }

  groups.sort((left, right) =>
    left.label.localeCompare(right.label, undefined, { sensitivity: "base" }),
  );

  if (otherItems.length > 0) {
    groups.push({
      id: STUDIO_OTHER_GROUP_ID,
      label: STUDIO_OTHER_GROUP_LABEL,
      // The fallback bucket is assembled from several prefixes, so it needs
      // re-sorting to stay alphabetical like every other group.
      items: sortByName(otherItems, getName),
      isOther: true,
    });
  }

  return groups;
}

function sortByName<T>(items: T[], getName: (item: T) => string): T[] {
  return [...items].sort((left, right) =>
    getName(left).localeCompare(getName(right), undefined, {
      sensitivity: "base",
    }),
  );
}

/**
 * Flattens groups back into a single render sequence.
 *
 * Keyboard navigation and search highlighting address tables by their position
 * in what is actually on screen, so the renderer needs the visible order - with
 * collapsed groups contributing nothing - rather than the group tree.
 */
export function flattenStudioTableGroups<T>(args: {
  groups: readonly StudioTableGroup<T>[];
  isExpanded: (groupId: string) => boolean;
}): Array<{ group: StudioTableGroup<T>; item: T; visibleIndex: number }> {
  const flattened: Array<{
    group: StudioTableGroup<T>;
    item: T;
    visibleIndex: number;
  }> = [];

  for (const group of args.groups) {
    if (!args.isExpanded(group.id)) {
      continue;
    }

    for (const item of group.items) {
      flattened.push({ group, item, visibleIndex: flattened.length });
    }
  }

  return flattened;
}
