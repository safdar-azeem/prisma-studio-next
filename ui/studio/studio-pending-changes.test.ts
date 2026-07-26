import { describe, expect, it, vi } from "vitest";

import type { TableUiState } from "./context";
import {
  areStudioPendingChangesEqual,
  getStudioPendingChanges,
  NO_STUDIO_PENDING_CHANGES,
  observeStudioPendingChanges,
} from "./studio-pending-changes";

function createTableUiState(
  overrides: Partial<TableUiState> & { id: string },
): TableUiState {
  return {
    editingFilter: undefined as never,
    rowSelectionState: {},
    stagedRows: [],
    stagedUpdates: [],
    ...overrides,
  };
}

/**
 * Minimal stand-in for the TanStack collection the provider passes in. Only the
 * two members the observer touches are implemented.
 */
function createFakeCollection(initial: TableUiState[]) {
  let rows = initial;
  const listeners = new Set<() => void>();

  return {
    collection: {
      get toArray() {
        return rows;
      },
      subscribeChanges(callback: () => void) {
        listeners.add(callback);
        return {
          unsubscribe() {
            listeners.delete(callback);
          },
        };
      },
    },
    setRows(next: TableUiState[]) {
      rows = next;
      for (const listener of listeners) {
        listener();
      }
    },
    get listenerCount() {
      return listeners.size;
    },
  };
}

describe("getStudioPendingChanges", () => {
  it("reports nothing pending for an empty or untouched collection", () => {
    expect(getStudioPendingChanges([])).toEqual(NO_STUDIO_PENDING_CHANGES);
    expect(
      getStudioPendingChanges([createTableUiState({ id: "public.users" })]),
    ).toEqual(NO_STUDIO_PENDING_CHANGES);
  });

  it("sums staged inserts and staged updates across every table", () => {
    const pendingChanges = getStudioPendingChanges([
      createTableUiState({
        id: "public.users",
        stagedRows: [{ email: "a@example.com" }],
      }),
      createTableUiState({
        id: "public.orders",
        stagedRows: [{ total: 1 }, { total: 2 }],
        stagedUpdates: [{ changes: {}, row: {}, rowId: "1" }],
      }),
    ]);

    expect(pendingChanges).toEqual({
      hasPendingChanges: true,
      stagedRowCount: 3,
      stagedUpdateCount: 1,
    });
  });

  it("treats a staged update alone as pending work", () => {
    expect(
      getStudioPendingChanges([
        createTableUiState({
          id: "public.users",
          stagedUpdates: [{ changes: { name: "x" }, row: {}, rowId: "7" }],
        }),
      ]).hasPendingChanges,
    ).toBe(true);
  });
});

describe("observeStudioPendingChanges", () => {
  it("reports the initial state immediately only when work is pending", () => {
    const onChange = vi.fn();
    const { collection } = createFakeCollection([]);

    const stop = observeStudioPendingChanges({
      collection: collection as never,
      onChange,
    });

    expect(onChange).not.toHaveBeenCalled();
    stop();
  });

  it("notifies when staged work appears and again when it is cleared", () => {
    const onChange = vi.fn();
    const fake = createFakeCollection([]);

    const stop = observeStudioPendingChanges({
      collection: fake.collection as never,
      onChange,
    });

    fake.setRows([
      createTableUiState({ id: "public.users", stagedRows: [{ a: 1 }] }),
    ]);

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenLastCalledWith({
      hasPendingChanges: true,
      stagedRowCount: 1,
      stagedUpdateCount: 0,
    });

    fake.setRows([createTableUiState({ id: "public.users" })]);

    expect(onChange).toHaveBeenCalledTimes(2);
    expect(onChange).toHaveBeenLastCalledWith(NO_STUDIO_PENDING_CHANGES);

    stop();
  });

  it("does not notify while an unrelated change leaves the summary identical", () => {
    const onChange = vi.fn();
    const fake = createFakeCollection([
      createTableUiState({ id: "public.users", stagedRows: [{ a: 1 }] }),
    ]);

    const stop = observeStudioPendingChanges({
      collection: fake.collection as never,
      onChange,
    });

    onChange.mockClear();

    fake.setRows([
      createTableUiState({
        id: "public.users",
        stagedRows: [{ a: 2 }],
        rowSelectionState: { "0": true },
      }),
    ]);

    expect(onChange).not.toHaveBeenCalled();
    stop();
  });

  it("unsubscribes and retracts a pending report when the host stops listening", () => {
    const onChange = vi.fn();
    const fake = createFakeCollection([
      createTableUiState({ id: "public.users", stagedRows: [{ a: 1 }] }),
    ]);

    const stop = observeStudioPendingChanges({
      collection: fake.collection as never,
      onChange,
    });

    expect(fake.listenerCount).toBe(1);
    onChange.mockClear();

    stop();

    expect(fake.listenerCount).toBe(0);
    expect(onChange).toHaveBeenCalledWith(NO_STUDIO_PENDING_CHANGES);
  });
});

describe("areStudioPendingChangesEqual", () => {
  it("compares the full summary, not just the boolean", () => {
    expect(
      areStudioPendingChangesEqual(
        { hasPendingChanges: true, stagedRowCount: 1, stagedUpdateCount: 0 },
        { hasPendingChanges: true, stagedRowCount: 2, stagedUpdateCount: 0 },
      ),
    ).toBe(false);
    expect(
      areStudioPendingChangesEqual(
        NO_STUDIO_PENDING_CHANGES,
        NO_STUDIO_PENDING_CHANGES,
      ),
    ).toBe(true);
  });
});
