import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { NavigationTableListItem } from "./use-navigation-table-list";
import { useNavigationTableGroups } from "./use-navigation-table-groups";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const uiStateValues = new Map<string, unknown>();

vi.mock("../studio/context", () => ({
  useStudio: () => useStudioMock(),
}));

vi.mock("./use-ui-state", async () => {
  const React = await vi.importActual<typeof import("react")>("react");

  return {
    useUiState: <T,>(key: string, initialValue: T) => {
      const [value, setValue] = React.useState<T>(() => {
        if (!uiStateValues.has(key)) {
          uiStateValues.set(key, initialValue);
        }

        return (uiStateValues.get(key) as T | undefined) ?? initialValue;
      });

      const setSharedValue = (updater: T | ((previous: T) => T)) => {
        setValue((previous) => {
          const nextValue =
            typeof updater === "function"
              ? (updater as (previous: T) => T)(previous)
              : updater;
          uiStateValues.set(key, nextValue);
          return nextValue;
        });
      };

      return [value, setSharedValue, () => undefined] as const;
    },
  };
});

const useStudioMock = vi.fn<() => { isTableGroupingEnabled: boolean }>();

function table(name: string, schema = "public"): NavigationTableListItem {
  return {
    id: `${schema}.${name}`,
    qualifiedName: `${schema}.${name}`,
    schema,
    table: name,
  };
}

const DEMO_PUBLIC_TABLES = [
  "all_data_types",
  "billing_accounts",
  "billing_invoices",
  "billing_payments",
  "feature_flags",
  "incidents",
  "inventory_items",
  "inventory_movements",
  "inventory_warehouses",
  "organizations",
  "support_agents",
  "support_comments",
  "support_tickets",
  "team_members",
].map((name) => table(name));

describe("useNavigationTableGroups", () => {
  beforeEach(() => {
    uiStateValues.clear();
    useStudioMock.mockReturnValue({ isTableGroupingEnabled: true });
  });

  afterEach(() => {
    vi.clearAllMocks();
    document.body.innerHTML = "";
  });

  it("derives Billing, Inventory, Support, and Other from the ppg-dev demo names", () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    let latest: ReturnType<typeof useNavigationTableGroups> | undefined;

    function Harness() {
      latest = useNavigationTableGroups({
        tables: DEMO_PUBLIC_TABLES,
        isSearchActive: false,
        activeTableId: "public.organizations",
      });
      return null;
    }

    act(() => {
      root.render(<Harness />);
    });

    expect(latest?.isGrouped).toBe(true);
    expect(latest?.groups.map((group) => group.label)).toEqual([
      "Billing",
      "Inventory",
      "Support",
      "Other",
    ]);
    expect(
      latest?.groups.find((group) => group.label === "Billing")?.items.map(
        (item) => item.table,
      ),
    ).toEqual([
      "billing_accounts",
      "billing_invoices",
      "billing_payments",
    ]);
    expect(
      latest?.groups.find((group) => group.label === "Other")?.items.map(
        (item) => item.table,
      ),
    ).toEqual([
      "all_data_types",
      "feature_flags",
      "incidents",
      "organizations",
      "team_members",
    ]);

    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it("stays flat when grouping is disabled", () => {
    useStudioMock.mockReturnValue({ isTableGroupingEnabled: false });

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    let latest: ReturnType<typeof useNavigationTableGroups> | undefined;

    function Harness() {
      latest = useNavigationTableGroups({
        tables: DEMO_PUBLIC_TABLES,
        isSearchActive: false,
        activeTableId: null,
      });
      return null;
    }

    act(() => {
      root.render(<Harness />);
    });

    expect(latest?.isGrouped).toBe(false);
    expect(latest?.groups).toEqual([]);

    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it("suspends grouping while search is active", () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    let latest: ReturnType<typeof useNavigationTableGroups> | undefined;

    function Harness() {
      latest = useNavigationTableGroups({
        tables: DEMO_PUBLIC_TABLES.filter((item) =>
          item.table.includes("billing"),
        ),
        isSearchActive: true,
        activeTableId: null,
      });
      return null;
    }

    act(() => {
      root.render(<Harness />);
    });

    expect(latest?.isGrouped).toBe(false);
    expect(latest?.groups).toEqual([]);

    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it("allows collapsing the active table's group and reopens it on table navigation", () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    let latest: ReturnType<typeof useNavigationTableGroups> | undefined;
    let activeTableId = "public.billing_invoices";

    function Harness() {
      latest = useNavigationTableGroups({
        tables: DEMO_PUBLIC_TABLES,
        isSearchActive: false,
        activeTableId,
      });
      return null;
    }

    act(() => {
      root.render(<Harness />);
    });

    const billingGroupId = latest?.groups.find(
      (group) => group.label === "Billing",
    )?.id;

    if (!billingGroupId || !latest) {
      throw new Error("Expected Billing group");
    }

    act(() => {
      latest?.toggleGroup(billingGroupId);
    });

    expect(latest.isExpanded(billingGroupId)).toBe(false);

    activeTableId = "public.billing_accounts";
    act(() => {
      root.render(<Harness />);
    });

    expect(latest.isExpanded(billingGroupId)).toBe(true);

    act(() => {
      root.unmount();
    });
    container.remove();
  });
});
