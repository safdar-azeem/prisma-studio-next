import { useCallback, useEffect, useMemo, useRef } from "react";

import { useStudio } from "../studio/context";
import {
  groupStudioTables,
  type StudioTableGroup,
} from "../studio/studio-table-grouping";
import type { NavigationTableListItem } from "./use-navigation-table-list";
import { useUiState } from "./use-ui-state";

const EXPANSION_STATE_KEY = "navigation-table-groups";

interface UseNavigationTableGroupsArgs {
  tables: NavigationTableListItem[];
  /** Grouping is suspended while a search is running. */
  isSearchActive: boolean;
  /** Qualified name of the table currently open, if any. */
  activeTableId: string | null;
}

export interface NavigationTableGroups {
  /**
   * False whenever the sidebar should render its plain flat list: grouping
   * disabled, a search in progress, or a schema with no repeated prefixes.
   */
  isGrouped: boolean;
  groups: StudioTableGroup<NavigationTableListItem>[];
  isExpanded: (groupId: string) => boolean;
  toggleGroup: (groupId: string) => void;
}

/**
 * Derives the grouped view of the navigation table list.
 *
 * Grouping deliberately steps aside in three cases, each of which would
 * otherwise make the sidebar worse rather than better:
 *
 * - **Searching.** Results must be immediately visible, not buried in a
 *   collapsed group, so a search always renders the flat filtered list. This
 *   also keeps the existing keyboard highlighting exact, since it addresses
 *   tables by their index in that flat list.
 * - **No repeated prefixes.** A single `Other` group wrapping every table is a
 *   flat list with extra furniture and an extra click.
 * - **Disabled.** The default, and byte-for-byte the previous behaviour.
 */
export function useNavigationTableGroups(
  args: UseNavigationTableGroupsArgs,
): NavigationTableGroups {
  const { tables, isSearchActive, activeTableId } = args;
  const { isTableGroupingEnabled } = useStudio();

  // Only deviations from the default are stored, so groups added by a later
  // migration appear expanded rather than inheriting someone else's collapse.
  const [collapsedGroupIds, setCollapsedGroupIds] = useUiState<
    Record<string, boolean>
  >(EXPANSION_STATE_KEY, {}, { persistent: true });

  const shouldGroup = isTableGroupingEnabled && !isSearchActive;

  const groups = useMemo(() => {
    if (!shouldGroup) {
      return [];
    }

    return groupStudioTables({
      items: tables,
      getName: (table) => table.table,
    });
  }, [shouldGroup, tables]);

  const activeGroupId = useMemo(() => {
    if (!activeTableId) {
      return null;
    }

    return (
      groups.find((group) =>
        group.items.some((table) => table.id === activeTableId),
      )?.id ?? null
    );
  }, [activeTableId, groups]);

  const previousActiveTableIdRef = useRef<string | null>(activeTableId);

  // When the user navigates to a table, open its group so the selection is
  // visible. Manual collapse after that is still allowed.
  useEffect(() => {
    const previousActiveTableId = previousActiveTableIdRef.current;
    previousActiveTableIdRef.current = activeTableId;

    if (!activeGroupId || previousActiveTableId === activeTableId) {
      return;
    }

    setCollapsedGroupIds((previous) => {
      if (previous[activeGroupId] !== true) {
        return previous;
      }

      const next = { ...previous };
      delete next[activeGroupId];
      return next;
    });
  }, [activeGroupId, activeTableId, setCollapsedGroupIds]);

  const isExpanded = useCallback(
    (groupId: string) => collapsedGroupIds[groupId] !== true,
    [collapsedGroupIds],
  );

  const toggleGroup = useCallback(
    (groupId: string) => {
      setCollapsedGroupIds((previous) => {
        const next = { ...previous };

        if (next[groupId]) {
          delete next[groupId];
        } else {
          next[groupId] = true;
        }

        return next;
      });
    },
    [setCollapsedGroupIds],
  );

  return {
    isGrouped: groups.length > 0,
    groups,
    isExpanded,
    toggleGroup,
  };
}
