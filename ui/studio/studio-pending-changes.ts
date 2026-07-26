import type { Collection } from "@tanstack/react-db";

import type { TableUiState } from "./context";

/**
 * Unsaved work Studio is currently holding in the browser.
 *
 * Rows staged for insert and edits staged for update live only in local state
 * until the user commits them, so leaving the current database - by navigating
 * away, by closing the tab, or by an embedder switching the connection - would
 * silently discard them or, worse, write them somewhere they were never
 * intended to go.
 */
export interface StudioPendingChanges {
  hasPendingChanges: boolean;
  /** Rows staged for insert but not yet committed. */
  stagedRowCount: number;
  /** Existing rows with edits staged but not yet committed. */
  stagedUpdateCount: number;
}

export const NO_STUDIO_PENDING_CHANGES: StudioPendingChanges = {
  hasPendingChanges: false,
  stagedRowCount: 0,
  stagedUpdateCount: 0,
};

export function getStudioPendingChanges(
  states: Iterable<TableUiState>,
): StudioPendingChanges {
  let stagedRowCount = 0;
  let stagedUpdateCount = 0;

  for (const state of states) {
    stagedRowCount += state.stagedRows?.length ?? 0;
    stagedUpdateCount += state.stagedUpdates?.length ?? 0;
  }

  return {
    hasPendingChanges: stagedRowCount > 0 || stagedUpdateCount > 0,
    stagedRowCount,
    stagedUpdateCount,
  };
}

export function areStudioPendingChangesEqual(
  left: StudioPendingChanges,
  right: StudioPendingChanges,
): boolean {
  return (
    left.hasPendingChanges === right.hasPendingChanges &&
    left.stagedRowCount === right.stagedRowCount &&
    left.stagedUpdateCount === right.stagedUpdateCount
  );
}

/**
 * Reports pending-change state to a host, without re-rendering Studio.
 *
 * The subscription is imperative on purpose: staged edits change on every
 * keystroke, and turning that into provider state would re-render the whole
 * Studio tree while a user types. The callback only fires when the summary
 * actually changes.
 */
export function observeStudioPendingChanges(args: {
  collection: Collection<TableUiState, string | number>;
  onChange: (pendingChanges: StudioPendingChanges) => void;
}): () => void {
  const { collection, onChange } = args;

  let lastReported = NO_STUDIO_PENDING_CHANGES;

  const report = () => {
    const pendingChanges = getStudioPendingChanges(collection.toArray);

    if (areStudioPendingChangesEqual(pendingChanges, lastReported)) {
      return;
    }

    lastReported = pendingChanges;
    onChange(pendingChanges);
  };

  report();

  const subscription = collection.subscribeChanges(report);

  return () => {
    subscription.unsubscribe();
    // A host that was told "unsaved work exists" must not be left believing it
    // after Studio stops reporting.
    if (lastReported.hasPendingChanges) {
      onChange(NO_STUDIO_PENDING_CHANGES);
    }
  };
}
