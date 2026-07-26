import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Navigation } from "./Navigation";
import { TABLE_GRID_FOCUS_REQUEST_UI_STATE_KEY } from "./navigation-ui-state";

let isDarkMode = false;

interface NavigationMockValue {
  createUrl: (values: Record<string, string>) => string;
  metadata: {
    activeTable: { name: string; schema: string };
    isFetching: boolean;
  };
  schemaParam: string;
  setSchemaParam: () => Promise<URLSearchParams>;
  setTableParam: () => Promise<URLSearchParams>;
  streamParam: string | null;
  viewParam: "table" | "schema" | "queries" | "console" | "sql" | "stream";
}

interface IntrospectionMockValue {
  data: {
    schemas: Record<string, { name: string; tables: Record<string, unknown> }>;
  };
  errorState?: {
    adapterSource: string;
    message: string;
    operation: "introspect";
    query: { parameters: unknown[]; sql: string } | undefined;
    queryPreview: string | null;
  } | null;
  hasResolvedIntrospection?: boolean;
  isFetching: boolean;
  isRefetching?: boolean;
  refetch?: () => Promise<unknown>;
}

interface StreamsMockValue {
  hasStreamsServer: boolean;
  isError: boolean;
  isLoading: boolean;
  refetch?: () => Promise<unknown>;
  streams: Array<{
    createdAt: string;
    epoch: number;
    expiresAt: string | null;
    name: string;
    nextOffset: string;
    sealedThrough: string;
    uploadedThrough: string;
  }>;
}

interface StudioMockValue {
  hasDatabase: boolean;
  isDarkMode: boolean;
  hasQueryInsights: boolean;
  isTableGroupingEnabled: boolean;
  navigationWidth: number;
  setNavigationWidth: (width: number) => void;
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
] as const;

const useNavigationMock = vi.fn<() => NavigationMockValue>();
const useIntrospectionMock = vi.fn<() => IntrospectionMockValue>();
const useStreamsMock = vi.fn<() => StreamsMockValue>();
const useHasMigrationHistoryMock = vi.fn<() => boolean>(() => false);
const useStudioMock = vi.fn<() => StudioMockValue>();
const uiStateValues = new Map<string, unknown>();
const setNavigationWidthMock = vi.fn<(width: number) => void>();
const refetchIntrospectionMock = vi.fn<() => Promise<unknown>>();
const refetchStreamsMock = vi.fn<() => Promise<unknown>>();

vi.mock("../hooks/use-navigation", () => ({
  useNavigation: () => useNavigationMock(),
}));

vi.mock("../hooks/use-introspection", () => ({
  useIntrospection: () => useIntrospectionMock(),
}));

vi.mock("../hooks/use-migrations", () => ({
  useHasMigrationHistory: () => useHasMigrationHistoryMock(),
}));

vi.mock("../hooks/use-streams", () => ({
  useStreams: () => useStreamsMock(),
}));

vi.mock("../hooks/use-navigation-table-list", () => ({
  useNavigationTableList: ({
    schema,
    searchTerm,
  }: {
    schema: string;
    searchTerm: string;
  }) => {
    const allTables = [
      ...DEMO_PUBLIC_TABLES.map((table) => ({
        id: `public.${table}`,
        qualifiedName: `public.${table}`,
        schema: "public",
        table,
      })),
      {
        id: "test_app.customers",
        qualifiedName: "test_app.customers",
        schema: "test_app",
        table: "customers",
      },
      {
        id: "test_app.order_items",
        qualifiedName: "test_app.order_items",
        schema: "test_app",
        table: "order_items",
      },
      {
        id: "test_app.orders",
        qualifiedName: "test_app.orders",
        schema: "test_app",
        table: "orders",
      },
      {
        id: "test_app.products",
        qualifiedName: "test_app.products",
        schema: "test_app",
        table: "products",
      },
      {
        id: "test_app.shipping_carriers",
        qualifiedName: "test_app.shipping_carriers",
        schema: "test_app",
        table: "shipping_carriers",
      },
      {
        id: "test_app.shipping_packages",
        qualifiedName: "test_app.shipping_packages",
        schema: "test_app",
        table: "shipping_packages",
      },
      {
        id: "test_app.shipping_shipments",
        qualifiedName: "test_app.shipping_shipments",
        schema: "test_app",
        table: "shipping_shipments",
      },
    ];
    const term = searchTerm.trim().toLowerCase();
    const tables = allTables
      .filter((table) => table.schema === schema)
      .filter((table) => {
        if (term.length === 0) {
          return true;
        }

        return (
          table.table.toLowerCase().includes(term) ||
          table.qualifiedName.toLowerCase().includes(term)
        );
      });

    return {
      isSearchActive: term.length > 0,
      tables,
    };
  },
}));

vi.mock("./context", () => ({
  MAX_NAVIGATION_WIDTH: 520,
  MIN_NAVIGATION_WIDTH: 192,
  useStudio: () => useStudioMock(),
}));

vi.mock("../hooks/use-ui-state", async () => {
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

      const resetValue = () => {
        uiStateValues.set(key, initialValue);
        setValue(initialValue);
      };

      return [value, setSharedValue, resetValue] as const;
    },
  };
});

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

function click(element: Element) {
  element.dispatchEvent(
    new MouseEvent("click", {
      bubbles: true,
      cancelable: true,
    }),
  );
}

function blur(element: Element) {
  element.dispatchEvent(
    new FocusEvent("blur", {
      bubbles: true,
      cancelable: true,
    }),
  );
  element.dispatchEvent(
    new FocusEvent("focusout", {
      bubbles: true,
      cancelable: true,
    }),
  );
}

function inputText(element: HTMLInputElement, value: string) {
  Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value",
  )?.set?.call(element, value);
  element.dispatchEvent(
    new Event("input", {
      bubbles: true,
      cancelable: true,
    }),
  );
  element.dispatchEvent(
    new Event("change", {
      bubbles: true,
      cancelable: true,
    }),
  );
}

function keyDown(element: Element, key: string) {
  element.dispatchEvent(
    new KeyboardEvent("keydown", {
      key,
      bubbles: true,
      cancelable: true,
    }),
  );
}

function pointerEvent(type: string, options: { clientX: number }) {
  return new PointerEvent(type, {
    bubbles: true,
    cancelable: true,
    clientX: options.clientX,
  });
}

function getSearchBlock(container: HTMLElement, blockKey: "tables") {
  return container.querySelector<HTMLElement>(
    `[data-testid="navigation-search-block-${blockKey}"]`,
  );
}

function getSection(container: HTMLElement, sectionKey: string) {
  return container.querySelector<HTMLElement>(
    `[data-testid="navigation-section-${sectionKey}"]`,
  );
}

function expandSection(container: HTMLElement, sectionKey: string) {
  const section = getSection(container, sectionKey);
  const toggle = section?.querySelector<HTMLButtonElement>(
    `button[aria-controls="navigation-${sectionKey}-items"]`,
  );

  if (!toggle) {
    throw new Error(`Expected ${sectionKey} section toggle`);
  }

  if (toggle.getAttribute("aria-expanded") === "true") {
    return section;
  }

  act(() => {
    click(toggle);
  });

  return section;
}

describe("Navigation", () => {
  beforeEach(() => {
    isDarkMode = false;
    useHasMigrationHistoryMock.mockReturnValue(false);
    setNavigationWidthMock.mockReset();
    refetchIntrospectionMock.mockReset();
    refetchStreamsMock.mockReset();
    refetchIntrospectionMock.mockResolvedValue(undefined);
    refetchStreamsMock.mockResolvedValue(undefined);
    useStudioMock.mockImplementation(() => ({
      hasDatabase: true,
      hasQueryInsights: false,
      isDarkMode,
      isTableGroupingEnabled: false,
      navigationWidth: 192,
      setNavigationWidth: setNavigationWidthMock,
    }));
    useNavigationMock.mockReturnValue({
      createUrl(values: Record<string, string>) {
        return `#${Object.entries(values)
          .map(([key, value]) => `${key}=${value}`)
          .join("&")}`;
      },
      metadata: {
        activeTable: { name: "organizations", schema: "public" },
        isFetching: false,
      },
      schemaParam: "public",
      setSchemaParam: vi.fn(() => Promise.resolve(new URLSearchParams())),
      setTableParam: vi.fn(() => Promise.resolve(new URLSearchParams())),
      streamParam: null,
      viewParam: "table",
    });

    useIntrospectionMock.mockReturnValue({
      data: {
        schemas: {
          public: {
            name: "public",
            tables: Object.fromEntries(
              DEMO_PUBLIC_TABLES.map((table) => [
                table,
                {
                  columns: {},
                  name: table,
                  schema: "public",
                },
              ]),
            ),
          },
          test_app: {
            name: "test_app",
            tables: {
              customers: {
                columns: {},
                name: "customers",
                schema: "test_app",
              },
              order_items: {
                columns: {},
                name: "order_items",
                schema: "test_app",
              },
              orders: { columns: {}, name: "orders", schema: "test_app" },
              products: { columns: {}, name: "products", schema: "test_app" },
              shipping_carriers: {
                columns: {},
                name: "shipping_carriers",
                schema: "test_app",
              },
              shipping_packages: {
                columns: {},
                name: "shipping_packages",
                schema: "test_app",
              },
              shipping_shipments: {
                columns: {},
                name: "shipping_shipments",
                schema: "test_app",
              },
            },
          },
        },
      },
      errorState: null,
      hasResolvedIntrospection: true,
      isFetching: false,
      isRefetching: false,
      refetch: refetchIntrospectionMock,
    });
    useStreamsMock.mockReturnValue({
      hasStreamsServer: true,
      isError: false,
      isLoading: false,
      refetch: refetchStreamsMock,
      streams: [
        {
          createdAt: "2026-03-09T10:00:00.000Z",
          epoch: 0,
          expiresAt: null,
          name: "audit-log",
          nextOffset: "0",
          sealedThrough: "0",
          uploadedThrough: "0",
        },
        {
          createdAt: "2026-03-09T10:00:00.000Z",
          epoch: 0,
          expiresAt: null,
          name: "prisma-wal",
          nextOffset: "0",
          sealedThrough: "0",
          uploadedThrough: "0",
        },
      ],
    });
  });

  afterEach(() => {
    vi.clearAllMocks();
    uiStateValues.clear();
    document.body.innerHTML = "";
    window.location.hash = "";
  });

  it("uses the dark-mode Prisma logo asset when Studio is dark", () => {
    const lightContainer = document.createElement("div");
    document.body.appendChild(lightContainer);
    const lightRoot = createRoot(lightContainer);

    act(() => {
      lightRoot.render(<Navigation />);
    });

    const lightLogo = lightContainer.querySelector<HTMLImageElement>(
      'img[alt="Prisma Logo"]',
    );

    expect(lightLogo).not.toBeNull();

    act(() => {
      lightRoot.unmount();
    });
    lightContainer.remove();

    isDarkMode = true;
    const darkContainer = document.createElement("div");
    document.body.appendChild(darkContainer);
    const darkRoot = createRoot(darkContainer);

    act(() => {
      darkRoot.render(<Navigation />);
    });

    const logo = darkContainer.querySelector<HTMLImageElement>(
      'img[alt="Prisma Logo"]',
    );

    expect(logo).not.toBeNull();
    expect(logo?.getAttribute("src")).not.toBe(lightLogo?.getAttribute("src"));
    expect(decodeURIComponent(logo?.getAttribute("src") ?? "")).toContain(
      "fill='white'",
    );

    act(() => {
      darkRoot.unmount();
    });
    darkContainer.remove();
  });

  it("renders table navigation hitboxes on the actual links", () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(<Navigation />);
    });

    const tableLink = [
      ...container.querySelectorAll<HTMLAnchorElement>("a"),
    ].find((link) => link.textContent?.trim() === "all_data_types");

    expect(tableLink).not.toBeUndefined();
    expect(tableLink?.getAttribute("data-sidebar")).toBe("menu-button");
    expect(tableLink?.parentElement?.tagName).toBe("NAV");

    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it("hides schema and table navigation when the session has no database", () => {
    useStudioMock.mockImplementation(() => ({
      hasDatabase: false,
      hasQueryInsights: false,
      isDarkMode,
      isTableGroupingEnabled: false,
      navigationWidth: 192,
      setNavigationWidth: setNavigationWidthMock,
    }));
    useNavigationMock.mockReturnValue({
      createUrl(values: Record<string, string>) {
        return `#${Object.entries(values)
          .map(([key, value]) => `${key}=${value}`)
          .join("&")}`;
      },
      metadata: {
        activeTable: { name: "organizations", schema: "public" },
        isFetching: false,
      },
      schemaParam: "public",
      setSchemaParam: vi.fn(() => Promise.resolve(new URLSearchParams())),
      setTableParam: vi.fn(() => Promise.resolve(new URLSearchParams())),
      streamParam: null,
      viewParam: "stream",
    });

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(<Navigation />);
    });

    expect(container.textContent).not.toContain("Tables");
    expect(container.textContent).not.toContain("Visualizer");
    expect(container.textContent).not.toContain("Queries");
    expect(container.textContent).not.toContain("Console");
    expect(container.textContent).not.toContain("SQL");
    expect(container.querySelector('button[aria-label="Schema"]')).toBeNull();
    expect(
      container.querySelector('button[aria-label="Search tables"]'),
    ).toBeNull();
    expect(container.textContent).toContain("Streams");
    expect(container.textContent).toContain("audit-log");

    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it("shows Queries directly under Visualizer only when query insights are configured", () => {
    const withoutQueriesContainer = document.createElement("div");
    document.body.appendChild(withoutQueriesContainer);
    const withoutQueriesRoot = createRoot(withoutQueriesContainer);

    act(() => {
      withoutQueriesRoot.render(<Navigation />);
    });

    expandSection(withoutQueriesContainer, "utilities");

    expect(withoutQueriesContainer.textContent).toContain("Visualizer");
    expect(withoutQueriesContainer.textContent).not.toContain("Queries");

    act(() => {
      withoutQueriesRoot.unmount();
    });
    withoutQueriesContainer.remove();

    useStudioMock.mockImplementation(() => ({
      hasDatabase: true,
      hasQueryInsights: true,
      isDarkMode,
      isTableGroupingEnabled: false,
      navigationWidth: 192,
      setNavigationWidth: setNavigationWidthMock,
    }));
    useNavigationMock.mockReturnValue({
      createUrl(values: Record<string, string>) {
        return `#${Object.entries(values)
          .map(([key, value]) => `${key}=${value}`)
          .join("&")}`;
      },
      metadata: {
        activeTable: { name: "organizations", schema: "public" },
        isFetching: false,
      },
      schemaParam: "public",
      setSchemaParam: vi.fn(() => Promise.resolve(new URLSearchParams())),
      setTableParam: vi.fn(() => Promise.resolve(new URLSearchParams())),
      streamParam: null,
      viewParam: "queries",
    });

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(<Navigation />);
    });

    const studioLinks = Array.from(
      container.querySelectorAll<HTMLAnchorElement>(
        'nav[aria-label="Utilities"] a',
      ),
    ).map((link) => link.textContent?.trim());

    expect(studioLinks.slice(0, 2)).toEqual(["Visualizer", "Queries"]);

    const queriesLink = Array.from(container.querySelectorAll("a")).find(
      (link) => link.textContent?.trim() === "Queries",
    );

    expect(queriesLink?.getAttribute("href")).toBe(
      "#schemaParam=public&viewParam=queries",
    );
    expect(queriesLink?.getAttribute("data-active")).toBe("true");

    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it("shows Migrations only when the ledger holds applied migrations", () => {
    // useHasMigrationHistory resolves false for a missing prisma_contract
    // schema, a missing ledger table, or an empty ledger — all three hide
    // the item (mock default from beforeEach).
    const withoutHistoryContainer = document.createElement("div");
    document.body.appendChild(withoutHistoryContainer);
    const withoutHistoryRoot = createRoot(withoutHistoryContainer);

    act(() => {
      withoutHistoryRoot.render(<Navigation />);
    });

    expandSection(withoutHistoryContainer, "utilities");

    expect(withoutHistoryContainer.textContent).not.toContain("Migrations");

    act(() => {
      withoutHistoryRoot.unmount();
    });
    withoutHistoryContainer.remove();

    useHasMigrationHistoryMock.mockReturnValue(true);

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(<Navigation />);
    });

    expandSection(container, "utilities");

    const migrationsLink = container.querySelector(
      '[data-testid="navigation-migrations-item"]',
    );

    expect(migrationsLink).not.toBeNull();
    expect(migrationsLink?.getAttribute("href")).toBe(
      "#schemaParam=public&viewParam=migrations",
    );

    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it("preserves selected schema when navigating between Studio views", () => {
    useStudioMock.mockImplementation(() => ({
      hasDatabase: true,
      hasQueryInsights: true,
      isDarkMode,
      isTableGroupingEnabled: false,
      navigationWidth: 192,
      setNavigationWidth: setNavigationWidthMock,
    }));
    useNavigationMock.mockReturnValue({
      createUrl(values: Record<string, string>) {
        return `#${Object.entries(values)
          .map(([key, value]) => `${key}=${value}`)
          .join("&")}`;
      },
      metadata: {
        activeTable: { name: "order_items", schema: "test_app" },
        isFetching: false,
      },
      schemaParam: "test_app",
      setSchemaParam: vi.fn(() => Promise.resolve(new URLSearchParams())),
      setTableParam: vi.fn(() => Promise.resolve(new URLSearchParams())),
      streamParam: null,
      viewParam: "sql",
    });

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(<Navigation />);
    });

    const studioLinksByText = new Map(
      Array.from(
        container.querySelectorAll<HTMLAnchorElement>(
          'nav[aria-label="Utilities"] a',
        ),
      ).map((link) => [link.textContent?.trim(), link.getAttribute("href")]),
    );

    expect(studioLinksByText.get("Visualizer")).toBe(
      "#schemaParam=test_app&viewParam=schema",
    );
    expect(studioLinksByText.get("Queries")).toBe(
      "#schemaParam=test_app&viewParam=queries",
    );
    expect(studioLinksByText.get("Console")).toBe(
      "#schemaParam=test_app&viewParam=console",
    );
    expect(studioLinksByText.get("SQL")).toBe(
      "#schemaParam=test_app&viewParam=sql",
    );

    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it("keeps the table search input visible and deactivates keyboard mode on blur", () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(<Navigation />);
    });

    const tablesBlock = getSearchBlock(container, "tables");
    const searchInput = container.querySelector<HTMLInputElement>(
      'input[aria-label="Search tables"]',
    );
    const refreshButton = container.querySelector(
      'button[aria-label="Refresh tables"]',
    );

    expect(tablesBlock?.getAttribute("data-search-open")).toBe("false");
    expect(searchInput).not.toBeNull();
    expect(refreshButton).not.toBeNull();
    expect(
      container.querySelector('button[aria-label="Search tables"]'),
    ).toBeNull();
    if (!searchInput || !tablesBlock) {
      throw new Error("Expected search controls to be rendered");
    }

    act(() => {
      searchInput.focus();
    });

    expect(tablesBlock.getAttribute("data-search-open")).toBe("true");

    act(() => {
      blur(searchInput);
    });

    expect(tablesBlock.getAttribute("data-search-open")).toBe("false");
    expect(
      container.querySelector('input[aria-label="Search tables"]'),
    ).not.toBeNull();

    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it("shows an actionable introspection recovery state instead of an empty-table message on startup failure", () => {
    const retryIntrospection = vi.fn(() => Promise.resolve());
    useNavigationMock.mockReturnValue({
      createUrl(values: Record<string, string>) {
        return `#${Object.entries(values)
          .map(([key, value]) => `${key}=${value}`)
          .join("&")}`;
      },
      metadata: {
        activeTable: { name: "organizations", schema: "public" },
        isFetching: false,
      },
      schemaParam: "missing",
      setSchemaParam: vi.fn(() => Promise.resolve(new URLSearchParams())),
      setTableParam: vi.fn(() => Promise.resolve(new URLSearchParams())),
      streamParam: null,
      viewParam: "table",
    });
    useIntrospectionMock.mockReturnValue({
      data: {
        schemas: {
          public: {
            name: "public",
            tables: {},
          },
        },
      },
      errorState: {
        adapterSource: "postgresql",
        message: "forced introspection failure",
        operation: "introspect",
        query: {
          parameters: [],
          sql: 'select "ns"."nspname" as "schema"',
        },
        queryPreview: 'select "ns"."nspname" as "schema"',
      },
      hasResolvedIntrospection: false,
      isFetching: false,
      isRefetching: false,
      refetch: retryIntrospection,
    });

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(<Navigation />);
    });

    expect(container.textContent).toContain("Schema metadata unavailable");
    expect(container.textContent).not.toContain("No tables found");

    const retryButton = [...container.querySelectorAll("button")].find(
      (button) => button.textContent?.trim() === "Retry",
    );

    expect(retryButton).not.toBeUndefined();

    act(() => {
      retryButton?.dispatchEvent(
        new MouseEvent("click", { bubbles: true, cancelable: true }),
      );
    });

    expect(retryIntrospection).toHaveBeenCalledTimes(1);

    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it("preserves a table search term after blur while deactivating keyboard mode", () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(<Navigation />);
    });

    const tablesBlock = getSearchBlock(container, "tables");
    const searchInput = container.querySelector<HTMLInputElement>(
      'input[aria-label="Search tables"]',
    );

    expect(tablesBlock).not.toBeNull();
    expect(searchInput).not.toBeNull();
    if (!searchInput || !tablesBlock) {
      throw new Error("Expected search controls to be rendered");
    }

    act(() => {
      searchInput.focus();
      inputText(searchInput, "inc");
    });

    expect(tablesBlock.getAttribute("data-search-open")).toBe("true");

    act(() => {
      blur(searchInput);
    });

    expect(tablesBlock.getAttribute("data-search-open")).toBe("false");
    expect(searchInput.value).toBe("inc");
    expect(tablesBlock.textContent).toContain("incidents");

    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it("renders a collapsed Streams section beneath the Tables list", () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(<Navigation />);
    });

    const tablesSection = getSection(container, "tables");
    const streamsSection = getSection(container, "streams");

    expect(tablesSection).not.toBeNull();
    expect(streamsSection).not.toBeNull();
    expect(streamsSection?.getAttribute("data-expanded")).toBe("false");
    expect(container.querySelector('nav[aria-label="Streams"]')).toBeNull();
    expect(container.querySelector('input[aria-label="Search streams"]')).toBeNull();

    expandSection(container, "streams");

    const streamsNav = container.querySelector('nav[aria-label="Streams"]');

    expect(streamsSection?.getAttribute("data-expanded")).toBe("true");
    expect(streamsNav).not.toBeNull();
    expect(streamsNav?.textContent).toContain("audit-log");
    expect(streamsNav?.textContent).toContain("prisma-wal");

    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it("hides the Streams section when Studio has no streams server configured", () => {
    useStreamsMock.mockReturnValue({
      hasStreamsServer: false,
      isError: false,
      isLoading: false,
      refetch: refetchStreamsMock,
      streams: [],
    });

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(<Navigation />);
    });

    const headings = [...container.querySelectorAll("h2")].map((heading) =>
      heading.textContent?.trim(),
    );

    expect(headings.some((heading) => heading?.startsWith("Tables"))).toBe(
      true,
    );
    expect(headings.some((heading) => heading?.startsWith("Streams"))).toBe(
      false,
    );
    expect(getSection(container, "streams")).toBeNull();
    expect(container.querySelector('nav[aria-label="Streams"]')).toBeNull();

    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it("renders stream links that route into the stream view and mark the active stream", () => {
    useNavigationMock.mockReturnValue({
      createUrl(values: Record<string, string>) {
        return `#${Object.entries(values)
          .map(([key, value]) => `${key}=${value}`)
          .join("&")}`;
      },
      metadata: {
        activeTable: { name: "organizations", schema: "public" },
        isFetching: false,
      },
      schemaParam: "public",
      setSchemaParam: vi.fn(() => Promise.resolve(new URLSearchParams())),
      setTableParam: vi.fn(() => Promise.resolve(new URLSearchParams())),
      streamParam: "prisma-wal",
      viewParam: "stream",
    });

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(<Navigation />);
    });

    const streamLink = Array.from(container.querySelectorAll("a")).find(
      (link) => link.textContent?.trim() === "prisma-wal",
    );

    expect(streamLink).toBeInstanceOf(HTMLAnchorElement);
    expect(streamLink?.getAttribute("href")).toBe(
      "#streamParam=prisma-wal&viewParam=stream",
    );
    expect(streamLink?.getAttribute("data-active")).toBe("true");

    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it("keeps Streams collapsed by default and expands when the user opens the section", () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(<Navigation />);
    });

    const streamsSection = getSection(container, "streams");
    expect(streamsSection?.getAttribute("data-expanded")).toBe("false");
    expect(
      container.querySelector('button[aria-label="Refresh streams"]'),
    ).toBeNull();

    expandSection(container, "streams");

    expect(streamsSection?.getAttribute("data-expanded")).toBe("true");
    expect(
      container.querySelector('button[aria-label="Refresh streams"]'),
    ).not.toBeNull();
    expect(container.querySelector('input[aria-label="Search streams"]')).toBeNull();

    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it("expands Streams automatically when the stream view is active", () => {
    useNavigationMock.mockReturnValue({
      createUrl(values: Record<string, string>) {
        return `#${Object.entries(values)
          .map(([key, value]) => `${key}=${value}`)
          .join("&")}`;
      },
      metadata: {
        activeTable: { name: "organizations", schema: "public" },
        isFetching: false,
      },
      schemaParam: "public",
      setSchemaParam: vi.fn(() => Promise.resolve(new URLSearchParams())),
      setTableParam: vi.fn(() => Promise.resolve(new URLSearchParams())),
      streamParam: "prisma-wal",
      viewParam: "stream",
    });

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(<Navigation />);
    });

    expect(getSection(container, "streams")?.getAttribute("data-expanded")).toBe(
      "true",
    );
    expect(container.querySelector('nav[aria-label="Streams"]')).not.toBeNull();

    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it("refreshes table metadata from the header action without opening search", () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(<Navigation />);
    });

    const refreshButton = container.querySelector(
      'button[aria-label="Refresh tables"]',
    );

    expect(refreshButton).not.toBeNull();
    if (!refreshButton) {
      throw new Error("Expected table refresh button to be rendered");
    }

    act(() => {
      click(refreshButton);
    });

    expect(refetchIntrospectionMock).toHaveBeenCalledTimes(1);
    expect(
      getSearchBlock(container, "tables")?.getAttribute("data-search-open"),
    ).toBe("false");

    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it("refreshes streams from the expanded section header", () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(<Navigation />);
    });

    expandSection(container, "streams");

    const refreshButton = container.querySelector(
      'button[aria-label="Refresh streams"]',
    );

    expect(refreshButton).not.toBeNull();
    if (!refreshButton) {
      throw new Error("Expected stream refresh button to be rendered");
    }

    act(() => {
      click(refreshButton);
    });

    expect(refetchStreamsMock).toHaveBeenCalledTimes(1);

    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it("renders the table search field permanently below the Utilities section", () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(<Navigation />);
    });

    const schemaTrigger = container.querySelector('button[aria-label="Schema"]');
    const tableSearch = container.querySelector(
      '[data-testid="navigation-table-search"]',
    );
    const searchInput = tableSearch?.querySelector("input");
    const utilitiesSection = getSection(container, "utilities");
    const tablesSection = getSection(container, "tables");

    expect(schemaTrigger).not.toBeNull();
    expect(tableSearch).not.toBeNull();
    expect(searchInput?.getAttribute("placeholder")).toBe("Search tables");
    expect(searchInput?.className).toContain("w-full");
    expect(searchInput?.className).toContain("pl-7");
    expect(container.textContent).toContain("⌘K");
    expect(container.textContent).toMatch(/Tables\s*\(\d+\)/);
    expect(utilitiesSection?.getAttribute("data-expanded")).toBe("false");
    expect(
      schemaTrigger &&
        utilitiesSection &&
        schemaTrigger.compareDocumentPosition(utilitiesSection) &
          Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      utilitiesSection &&
        tableSearch &&
        utilitiesSection.compareDocumentPosition(tableSearch) &
          Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      tableSearch &&
        tablesSection &&
        tableSearch.compareDocumentPosition(tablesSection) &
          Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it("clears and blurs table search on Escape", () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(<Navigation />);
    });

    const tablesBlock = getSearchBlock(container, "tables");
    const searchInput = container.querySelector<HTMLInputElement>(
      'input[aria-label="Search tables"]',
    );

    expect(tablesBlock).not.toBeNull();
    expect(searchInput).not.toBeNull();
    if (!searchInput || !tablesBlock) {
      throw new Error("Expected search controls to be rendered");
    }

    act(() => {
      searchInput.focus();
      inputText(searchInput, "team");
    });
    expect(tablesBlock.getAttribute("data-search-open")).toBe("true");

    act(() => {
      keyDown(searchInput, "Escape");
    });

    expect(tablesBlock.getAttribute("data-search-open")).toBe("false");
    expect(searchInput.value).toBe("");
    expect(document.activeElement).not.toBe(searchInput);

    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it("supports arrow-key selection and Enter navigation in table search", () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(<Navigation />);
    });

    const searchInput = container.querySelector<HTMLInputElement>(
      'input[aria-label="Search tables"]',
    );

    expect(searchInput).not.toBeNull();
    if (!searchInput) {
      throw new Error("Expected search controls to be rendered");
    }

    act(() => {
      searchInput.focus();
      inputText(searchInput, "support");
    });

    act(() => {
      keyDown(searchInput, "ArrowDown");
    });

    let highlightedTable = container.querySelector(
      '[data-search-highlighted="true"]',
    );
    expect(highlightedTable?.textContent).toContain("support_comments");

    act(() => {
      keyDown(searchInput, "ArrowUp");
    });

    highlightedTable = container.querySelector(
      '[data-search-highlighted="true"]',
    );
    expect(highlightedTable?.textContent).toContain("support_agents");

    act(() => {
      keyDown(searchInput, "ArrowDown");
    });

    act(() => {
      keyDown(searchInput, "Enter");
    });

    expect(window.location.hash).toBe(
      "#schemaParam=public&tableParam=support_comments&viewParam=table",
    );
    expect(
      getSearchBlock(container, "tables")?.getAttribute("data-search-open"),
    ).toBe("false");
    expect(document.activeElement).not.toBe(searchInput);
    expect(uiStateValues.get(TABLE_GRID_FOCUS_REQUEST_UI_STATE_KEY)).toEqual({
      requestId: 1,
      tableId: "public.support_comments",
    });

    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it("clears table search and requests grid focus on mouse selection", () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(<Navigation />);
    });

    const searchInput = container.querySelector<HTMLInputElement>(
      'input[aria-label="Search tables"]',
    );

    expect(searchInput).not.toBeNull();
    if (!searchInput) {
      throw new Error("Expected search controls to be rendered");
    }

    act(() => {
      searchInput.focus();
      inputText(searchInput, "team");
    });

    const teamMembersLink = Array.from(container.querySelectorAll("a")).find(
      (link) => link.textContent?.trim() === "team_members",
    );

    if (!(teamMembersLink instanceof HTMLAnchorElement)) {
      throw new Error("Expected team_members link to be rendered");
    }

    act(() => {
      click(teamMembersLink);
    });

    expect(window.location.hash).toBe(
      "#schemaParam=public&tableParam=team_members&viewParam=table",
    );
    expect(
      getSearchBlock(container, "tables")?.getAttribute("data-search-open"),
    ).toBe("false");
    expect(searchInput.value).toBe("");
    expect(document.activeElement).not.toBe(searchInput);
    expect(uiStateValues.get(TABLE_GRID_FOCUS_REQUEST_UI_STATE_KEY)).toEqual({
      requestId: 1,
      tableId: "public.team_members",
    });

    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it("lets the user resize the navigation width by dragging the edge", () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(<Navigation />);
    });

    const navigation = container.querySelector<HTMLElement>(
      '[data-testid="studio-navigation"]',
    );
    const resizeHandle = container.querySelector<HTMLElement>(
      '[data-testid="navigation-resize-handle"]',
    );

    expect(navigation?.style.width).toBe("192px");
    expect(resizeHandle).not.toBeNull();
    expect(resizeHandle?.childElementCount).toBe(0);

    act(() => {
      resizeHandle?.dispatchEvent(
        pointerEvent("pointerdown", { clientX: 192 }),
      );
    });

    act(() => {
      window.dispatchEvent(pointerEvent("pointermove", { clientX: 320 }));
    });

    expect(navigation?.style.width).toBe("320px");

    act(() => {
      window.dispatchEvent(pointerEvent("pointerup", { clientX: 320 }));
    });

    expect(setNavigationWidthMock).toHaveBeenCalledWith(320);

    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it("groups demo tables by detected prefixes when tableGrouping is enabled", () => {
    useStudioMock.mockImplementation(() => ({
      hasDatabase: true,
      hasQueryInsights: false,
      isDarkMode,
      isTableGroupingEnabled: true,
      navigationWidth: 192,
      setNavigationWidth: setNavigationWidthMock,
    }));

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(<Navigation />);
    });

    const groupHeaders = Array.from(
      container.querySelectorAll<HTMLElement>('[aria-controls^="group:"]'),
    );
    const groupLabels = groupHeaders.map(
      (element) => element.textContent ?? "",
    );

    expect(groupLabels.some((label) => label.includes("Billing"))).toBe(true);
    expect(groupLabels.some((label) => label.includes("Inventory"))).toBe(true);
    expect(groupLabels.some((label) => label.includes("Support"))).toBe(true);
    expect(groupLabels.some((label) => label.includes("Other"))).toBe(true);

    // Expanded by default: domain tables and ungrouped tables remain reachable.
    expect(container.textContent).toContain("billing_invoices");
    expect(container.textContent).toContain("support_tickets");
    expect(container.textContent).toContain("inventory_items");
    expect(container.textContent).toContain("organizations");

    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it("keeps a flat table list when tableGrouping is disabled", () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(<Navigation />);
    });

    expect(
      container.querySelector('[aria-controls^="group:"]'),
    ).toBeNull();
    expect(container.textContent).toContain("billing_accounts");
    expect(container.textContent).toContain("organizations");

    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it("collapses and expands detected groups including the active table's group", () => {
    useStudioMock.mockImplementation(() => ({
      hasDatabase: true,
      hasQueryInsights: false,
      isDarkMode,
      isTableGroupingEnabled: true,
      navigationWidth: 192,
      setNavigationWidth: setNavigationWidthMock,
    }));
    useNavigationMock.mockReturnValue({
      createUrl(values: Record<string, string>) {
        return `#${Object.entries(values)
          .map(([key, value]) => `${key}=${value}`)
          .join("&")}`;
      },
      metadata: {
        activeTable: { name: "billing_invoices", schema: "public" },
        isFetching: false,
      },
      schemaParam: "public",
      setSchemaParam: vi.fn(() => Promise.resolve(new URLSearchParams())),
      setTableParam: vi.fn(() => Promise.resolve(new URLSearchParams())),
      streamParam: null,
      viewParam: "table",
    });

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(<Navigation />);
    });

    const supportGroup = Array.from(
      container.querySelectorAll<HTMLElement>('[aria-controls^="group:"]'),
    ).find((element) => element.textContent?.includes("Support"));

    if (!supportGroup) {
      throw new Error("Expected Support group header");
    }

    expect(container.textContent).toContain("support_tickets");

    act(() => {
      click(supportGroup);
    });

    expect(supportGroup.getAttribute("aria-expanded")).toBe("false");
    expect(container.textContent).not.toContain("support_tickets");
    expect(container.textContent).toContain("billing_invoices");

    const billingGroup = Array.from(
      container.querySelectorAll<HTMLElement>('[aria-controls^="group:"]'),
    ).find((element) => element.textContent?.includes("Billing"));

    if (!billingGroup) {
      throw new Error("Expected Billing group header");
    }

    act(() => {
      click(billingGroup);
    });

    expect(billingGroup.getAttribute("aria-expanded")).toBe("false");
    expect(container.textContent).not.toContain("billing_invoices");

    act(() => {
      click(billingGroup);
    });

    expect(billingGroup.getAttribute("aria-expanded")).toBe("true");
    expect(container.textContent).toContain("billing_invoices");

    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it("returns a flat filtered list while searching across grouped tables", () => {
    useStudioMock.mockImplementation(() => ({
      hasDatabase: true,
      hasQueryInsights: false,
      isDarkMode,
      isTableGroupingEnabled: true,
      navigationWidth: 192,
      setNavigationWidth: setNavigationWidthMock,
    }));

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(<Navigation />);
    });

    const searchInput = container.querySelector<HTMLInputElement>(
      'input[aria-label="Search tables"]',
    );

    if (!searchInput) {
      throw new Error("Expected search controls to be rendered");
    }

    act(() => {
      inputText(searchInput, "billing");
    });

    expect(
      container.querySelector('[aria-controls^="group:"]'),
    ).toBeNull();
    expect(container.textContent).toContain("billing_accounts");
    expect(container.textContent).toContain("billing_invoices");
    expect(container.textContent).toContain("billing_payments");
    expect(container.textContent).not.toContain("support_tickets");

    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it("groups tables in test_app after switching schemas", () => {
    useStudioMock.mockImplementation(() => ({
      hasDatabase: true,
      hasQueryInsights: false,
      isDarkMode,
      isTableGroupingEnabled: true,
      navigationWidth: 192,
      setNavigationWidth: setNavigationWidthMock,
    }));
    useNavigationMock.mockReturnValue({
      createUrl(values: Record<string, string>) {
        return `#${Object.entries(values)
          .map(([key, value]) => `${key}=${value}`)
          .join("&")}`;
      },
      metadata: {
        activeTable: { name: "shipping_shipments", schema: "test_app" },
        isFetching: false,
      },
      schemaParam: "test_app",
      setSchemaParam: vi.fn(() => Promise.resolve(new URLSearchParams())),
      setTableParam: vi.fn(() => Promise.resolve(new URLSearchParams())),
      streamParam: null,
      viewParam: "table",
    });

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(<Navigation />);
    });

    expect(container.textContent).toContain("Shipping");
    expect(container.textContent).toContain("shipping_carriers");
    expect(container.textContent).toContain("customers");
    expect(container.textContent).toContain("Other");

    act(() => {
      root.unmount();
    });
    container.remove();
  });
});
