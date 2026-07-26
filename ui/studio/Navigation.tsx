import { Slot } from "@radix-ui/react-slot";
import {
  ChevronRight,
  Database,
  GitBranch,
  Network,
  RefreshCw,
  Search,
  SquareTerminal,
  Table2,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import PrismaLogo from "../../assets/prisma.svg";
import PrismaLightSymbol from "../../assets/prisma-light-symbol.svg";
import { Input } from "../components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../components/ui/select";
import { Skeleton } from "../components/ui/skeleton";
import { useIntrospection } from "../hooks/use-introspection";
import { useHasMigrationHistory } from "../hooks/use-migrations";
import { useNavigation } from "../hooks/use-navigation";
import { useNavigationTableGroups } from "../hooks/use-navigation-table-groups";
import { useNavigationTableList } from "../hooks/use-navigation-table-list";
import { useStreams } from "../hooks/use-streams";
import { useUiState } from "../hooks/use-ui-state";
import { cn } from "../lib/utils";
import {
  MAX_NAVIGATION_WIDTH,
  MIN_NAVIGATION_WIDTH,
  useStudio,
} from "./context";
import { IntrospectionStatusNotice } from "./IntrospectionStatusNotice";
import {
  type NavigationSectionUiState,
  STREAMS_SECTION_UI_STATE_KEY,
  TABLE_GRID_FOCUS_REQUEST_UI_STATE_KEY,
  TABLE_SEARCH_UI_STATE_KEY,
  type TableGridFocusRequestUiState,
  type TableSearchUiState,
  UTILITIES_SECTION_UI_STATE_KEY,
} from "./navigation-ui-state";

type NavigationProps = {
  className?: string;
} & React.HTMLAttributes<HTMLDivElement>;

export function Navigation({ className }: NavigationProps) {
  const { metadata, createUrl, streamParam, viewParam, schemaParam } =
    useNavigation();
  const {
    hasDatabase,
    hasQueryInsights,
    isDarkMode,
    navigationWidth,
    setNavigationWidth,
  } = useStudio();
  const { isFetching, activeTable } = metadata;
  const {
    data: introspection,
    errorState,
    hasResolvedIntrospection,
    isRefetching,
    refetch,
  } = useIntrospection();
  const hasMigrationHistory = useHasMigrationHistory();
  const [tableSearchUiState, setTableSearchUiState] =
    useUiState<TableSearchUiState>(TABLE_SEARCH_UI_STATE_KEY, {
      isOpen: false,
      term: "",
    });
  const [utilitiesSectionUiState, setUtilitiesSectionUiState] =
    useUiState<NavigationSectionUiState>(UTILITIES_SECTION_UI_STATE_KEY, {
      isExpanded: false,
    });
  const [streamsSectionUiState, setStreamsSectionUiState] =
    useUiState<NavigationSectionUiState>(STREAMS_SECTION_UI_STATE_KEY, {
      isExpanded: false,
    });
  const [, setTableGridFocusRequest] = useUiState<TableGridFocusRequestUiState>(
    TABLE_GRID_FOCUS_REQUEST_UI_STATE_KEY,
    {
      requestId: 0,
      tableId: null,
    },
  );
  const [highlightedTableIndex, setHighlightedTableIndex] = useState(-1);
  const [draftNavigationWidth, setDraftNavigationWidth] = useState<
    number | null
  >(null);
  const [isNavigationResizing, setIsNavigationResizing] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const navigationResizeStateRef = useRef<{
    lastClientX: number;
    startWidth: number;
    startX: number;
  } | null>(null);
  const { tables, isSearchActive: tableSearchActive } = useNavigationTableList({
    schema: schemaParam,
    searchTerm: tableSearchUiState.term,
  });
  const schemaTableCount = useMemo(() => {
    const schemaTables =
      introspection.schemas[schemaParam ?? ""]?.tables ?? {};

    return Object.keys(schemaTables).length;
  }, [introspection.schemas, schemaParam]);
  const tableListKey = useMemo(
    () => tables.map((table) => table.id).join("|"),
    [tables],
  );
  const activeTableId = activeTable
    ? `${activeTable.schema}.${activeTable.name}`
    : null;
  const tableGroups = useNavigationTableGroups({
    tables,
    isSearchActive: tableSearchActive,
    activeTableId,
  });
  const isInitialIntrospectionLoad = isFetching && !hasResolvedIntrospection;
  const hasStartupIntrospectionFailure =
    errorState != null && !hasResolvedIntrospection;
  const hasRecoverableIntrospectionWarning =
    errorState != null && hasResolvedIntrospection;
  const prismaLogoSrc = isDarkMode ? PrismaLightSymbol : PrismaLogo;
  const resolvedNavigationWidth = draftNavigationWidth ?? navigationWidth;
  const {
    hasStreamsServer,
    isError: hasStreamsError,
    isLoading: isStreamsLoading,
    refetch: refetchStreams,
    streams,
  } = useStreams();

  const clampNavigationWidth = useCallback((width: number) => {
    const viewportMaxWidth =
      typeof window === "undefined"
        ? MAX_NAVIGATION_WIDTH
        : Math.max(
            MIN_NAVIGATION_WIDTH,
            Math.min(MAX_NAVIGATION_WIDTH, Math.floor(window.innerWidth * 0.6)),
          );

    return Math.min(
      viewportMaxWidth,
      Math.max(MIN_NAVIGATION_WIDTH, Math.round(width)),
    );
  }, []);

  useEffect(() => {
    if (!tableSearchUiState.isOpen) {
      return;
    }

    searchInputRef.current?.focus();
    searchInputRef.current?.select();
  }, [tableSearchUiState.isOpen]);

  useEffect(() => {
    if (!tableSearchUiState.isOpen) {
      setHighlightedTableIndex(-1);
      return;
    }

    const tableIds = tableListKey.length > 0 ? tableListKey.split("|") : [];
    const activeIndex =
      viewParam === "table" && activeTableId
        ? tableIds.indexOf(activeTableId)
        : -1;

    setHighlightedTableIndex(
      activeIndex >= 0 ? activeIndex : tableIds.length > 0 ? 0 : -1,
    );
  }, [
    activeTableId,
    tableListKey,
    tableSearchUiState.isOpen,
    tableSearchUiState.term,
    viewParam,
  ]);

  useEffect(() => {
    const isUtilityView =
      viewParam === "schema" ||
      viewParam === "queries" ||
      viewParam === "console" ||
      viewParam === "sql" ||
      viewParam === "migrations";

    if (!isUtilityView) {
      return;
    }

    setUtilitiesSectionUiState((previous) =>
      previous.isExpanded ? previous : { isExpanded: true },
    );
  }, [setUtilitiesSectionUiState, viewParam]);

  useEffect(() => {
    if (viewParam !== "stream") {
      return;
    }

    setStreamsSectionUiState((previous) =>
      previous.isExpanded ? previous : { isExpanded: true },
    );
  }, [setStreamsSectionUiState, viewParam]);

  useEffect(() => {
    if (
      !isNavigationResizing &&
      draftNavigationWidth !== null &&
      draftNavigationWidth === navigationWidth
    ) {
      setDraftNavigationWidth(null);
    }
  }, [draftNavigationWidth, isNavigationResizing, navigationWidth]);

  useEffect(() => {
    if (!isNavigationResizing) {
      return;
    }

    const previousCursor = document.body.style.cursor;
    const previousUserSelect = document.body.style.userSelect;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";

    const handlePointerMove = (event: PointerEvent) => {
      const resizeState = navigationResizeStateRef.current;

      if (!resizeState) {
        return;
      }

      resizeState.lastClientX = event.clientX;
      setDraftNavigationWidth(
        clampNavigationWidth(
          resizeState.startWidth + (event.clientX - resizeState.startX),
        ),
      );
    };

    const handlePointerUp = () => {
      const resizeState = navigationResizeStateRef.current;

      if (!resizeState) {
        return;
      }

      const nextWidth = clampNavigationWidth(
        resizeState.startWidth + (resizeState.lastClientX - resizeState.startX),
      );

      navigationResizeStateRef.current = null;
      setDraftNavigationWidth(nextWidth);
      setIsNavigationResizing(false);
      setNavigationWidth(nextWidth);
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);

    return () => {
      document.body.style.cursor = previousCursor;
      document.body.style.userSelect = previousUserSelect;
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
    };
  }, [clampNavigationWidth, isNavigationResizing, setNavigationWidth]);

  function openTableSearch() {
    setTableSearchUiState((previous) => ({
      ...previous,
      isOpen: true,
    }));
  }

  function deactivateTableSearch() {
    setTableSearchUiState((previous) => ({
      ...previous,
      isOpen: false,
    }));
  }

  function closeTableSearch() {
    searchInputRef.current?.blur();
    setTableSearchUiState({
      isOpen: false,
      term: "",
    });
  }

  function setTableSearchTerm(term: string) {
    setTableSearchUiState((previous) => ({
      ...previous,
      isOpen: true,
      term,
    }));
  }

  function navigateToTable(args: { schema: string; table: string }) {
    window.location.hash = createUrl({
      schemaParam: args.schema,
      tableParam: args.table,
      viewParam: "table",
    });
  }

  function requestTableGridFocus(args: { schema: string; table: string }) {
    setTableGridFocusRequest((previous) => ({
      requestId: previous.requestId + 1,
      tableId: `${args.schema}.${args.table}`,
    }));
  }

  function selectTable(args: { schema: string; table: string }) {
    requestTableGridFocus(args);
    closeTableSearch();
    navigateToTable(args);
  }

  function navigateToStream(name: string) {
    window.location.hash = createUrl({
      streamParam: name,
      viewParam: "stream",
    });
  }

  function selectStream(name: string) {
    navigateToStream(name);
  }

  function handleTableSearchKeyDown(
    event: React.KeyboardEvent<HTMLInputElement>,
  ) {
    if (event.key === "Escape") {
      event.preventDefault();
      closeTableSearch();
      return;
    }

    if (tables.length === 0) {
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setHighlightedTableIndex((current) => {
        if (current < 0) {
          return 0;
        }

        return Math.min(current + 1, tables.length - 1);
      });
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      setHighlightedTableIndex((current) => {
        if (current < 0) {
          return tables.length - 1;
        }

        return Math.max(current - 1, 0);
      });
      return;
    }

    if (event.key === "Enter" && highlightedTableIndex >= 0) {
      event.preventDefault();
      const selectedTable = tables[highlightedTableIndex];

      if (!selectedTable) {
        return;
      }

      selectTable({
        schema: selectedTable.schema,
        table: selectedTable.table,
      });
    }
  }

  const handleResizePointerDown = useCallback(
    (event: React.PointerEvent<HTMLButtonElement>) => {
      if (event.button !== 0) {
        return;
      }

      navigationResizeStateRef.current = {
        lastClientX: event.clientX,
        startWidth: resolvedNavigationWidth,
        startX: event.clientX,
      };
      setDraftNavigationWidth(resolvedNavigationWidth);
      setIsNavigationResizing(true);
      event.preventDefault();
    },
    [resolvedNavigationWidth],
  );

  const handleResizeKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLButtonElement>) => {
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        setNavigationWidth(clampNavigationWidth(navigationWidth - 16));
        return;
      }

      if (event.key === "ArrowRight") {
        event.preventDefault();
        setNavigationWidth(clampNavigationWidth(navigationWidth + 16));
        return;
      }

      if (event.key === "Home") {
        event.preventDefault();
        setNavigationWidth(MIN_NAVIGATION_WIDTH);
        return;
      }

      if (event.key === "End") {
        event.preventDefault();
        setNavigationWidth(
          clampNavigationWidth(
            typeof window === "undefined"
              ? MAX_NAVIGATION_WIDTH
              : Math.floor(window.innerWidth * 0.6),
          ),
        );
      }
    },
    [clampNavigationWidth, navigationWidth, setNavigationWidth],
  );

  const sideBarClasses = cn(
    "relative flex border-r border-border shrink-0 flex-col overflow-y-auto min-h-full h-0 text-card-foreground shadow-xs rounded-none",
    className,
  );
  const navigationItemClasses =
    "py-1 font-mono text-xs text-foreground/60 hover:text-foreground transition-all cursor-pointer data-[active=true]:bg-accent data-[active=true]:foreground data-[active=true]:text-foreground";

  /**
   * One table row. Shared by the flat and grouped renderers so the two paths
   * can never drift in behaviour or styling.
   *
   * `index` addresses the row in the flat search list; grouped rendering only
   * happens when search is closed, so it passes -1 and highlighting is inert.
   */
  const renderTableItem = (
    table: (typeof tables)[number],
    index: number,
  ) => {
    // `index` is -1 for grouped rendering, which has no flat-list position.
    // Without the `index >= 0` guard that sentinel compares equal to the
    // "nothing highlighted" state of `highlightedTableIndex`, and every
    // grouped row highlights at once the moment search opens.
    const isHighlighted =
      tableSearchUiState.isOpen &&
      index >= 0 &&
      index === highlightedTableIndex;
    const isCurrentTable =
      activeTable?.schema === table.schema &&
      activeTable?.name === table.table &&
      viewParam === "table";

    return (
      <Navigation.Item
        key={table.id}
        asChild
        data-search-highlighted={isHighlighted ? "true" : "false"}
        isActive={tableSearchUiState.isOpen ? isHighlighted : isCurrentTable}
        className={navigationItemClasses}
        onMouseEnter={() => {
          if (!tableSearchUiState.isOpen || index < 0) {
            return;
          }

          setHighlightedTableIndex(index);
        }}
      >
        <a
          href={createUrl({
            tableParam: table.table,
            schemaParam: table.schema,
            viewParam: "table",
          })}
          className="flex w-full min-w-0 items-center gap-2"
          onClick={(event) => {
            if (
              event.button !== 0 ||
              event.altKey ||
              event.ctrlKey ||
              event.metaKey ||
              event.shiftKey
            ) {
              return;
            }

            event.preventDefault();
            selectTable({
              schema: table.schema,
              table: table.table,
            });
          }}
        >
          <Table2
            aria-hidden="true"
            size={14}
            className="shrink-0 text-muted-foreground/60"
          />
          <span className="min-w-0 truncate">{table.table}</span>
        </a>
      </Navigation.Item>
    );
  };

  return (
    <div
      className={sideBarClasses}
      data-testid="studio-navigation"
      style={{ width: `${resolvedNavigationWidth}px` }}
    >
      <div className="flex items-center gap-2 pt-4 pb-0.5 px-4">
        <img src={prismaLogoSrc} alt="Prisma Logo" className="h-6 w-auto" />
        <span className="text-lg font-medium font-sans">Prisma Studio Next</span>
      </div>

      {hasDatabase ? (
        <>
          <Navigation.SchemaSelector />

          <div
            className="border-t border-border/60 pt-3 mb-0.5 px-3 "
            data-search-open={tableSearchUiState.isOpen ? "true" : "false"}
            data-testid="navigation-table-search"
          >
            <div
              className="relative"
              data-testid="navigation-search-input-wrapper-tables"
            >
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-2 size-3 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                aria-label="Search tables"
                className="h-7 w-full min-w-0 bg-background py-0 pr-10 pl-7 text-xs shadow-none"
                onBlur={deactivateTableSearch}
                onChange={(event) => {
                  setTableSearchTerm(event.currentTarget.value);
                }}
                onFocus={openTableSearch}
                onKeyDown={handleTableSearchKeyDown}
                placeholder="Search tables"
                ref={searchInputRef}
                value={tableSearchUiState.term}
              />
              <kbd className="pointer-events-none absolute top-1/2 right-1.5 -translate-y-1/2 rounded border border-border bg-muted px-1 py-0.5 font-sans text-[9px] leading-none font-medium text-muted-foreground">
                ⌘K
              </kbd>
            </div>
          </div>

          <Navigation.Section
            itemCount={schemaTableCount}
            onRefresh={() => void refetch()}
            refreshAriaLabel="Refresh tables"
            sectionKey="tables"
            title="Tables"
          >
            <div
          
              data-search-open={tableSearchUiState.isOpen ? "true" : "false"}
              data-testid="navigation-search-block-tables"
            >
              {hasStartupIntrospectionFailure ? (
                <IntrospectionStatusNotice
                  className="mx-2 mb-2"
                  compact
                  description="Retry to reload schema and table metadata."
                  isRetrying={isRefetching}
                  message={errorState.message}
                  onRetry={() => void refetch()}
                  queryPreview={errorState.queryPreview}
                  source={errorState.adapterSource}
                  title="Schema metadata unavailable"
                />
              ) : (
                <>
                  {hasRecoverableIntrospectionWarning && (
                    <IntrospectionStatusNotice
                      className="mx-2 mb-2"
                      compact
                      description="Studio is showing the last successful schema snapshot."
                      isRetrying={isRefetching}
                      message={errorState.message}
                      onRetry={() => void refetch()}
                      queryPreview={errorState.queryPreview}
                      source={errorState.adapterSource}
                      title="Schema refresh failed"
                      variant="warning"
                    />
                  )}
                  {isInitialIntrospectionLoad ? (
                    Array(4)
                      .fill(null)
                      .map((_, index) => (
                        <Navigation.Item key={index} wrapChildrenInSpan={false}>
                          <Skeleton className="h-3 w-full" />
                        </Navigation.Item>
                      ))
                  ) : tables.length > 0 ? (
                    tableGroups.isGrouped ? (
                      tableGroups.groups.map((group) => {
                        const isGroupExpanded = tableGroups.isExpanded(
                          group.id,
                        );

                        return (
                          <div key={group.id}>
                            <Navigation.Item
                              aria-controls={`${group.id}-items`}
                              aria-expanded={isGroupExpanded}
                              className="w-full cursor-pointer py-1 font-mono text-[13.5px] text-foreground/70 transition-colors hover:text-foreground"
                              onClick={() => tableGroups.toggleGroup(group.id)}
                              wrapChildrenInSpan={false}
                            >
                              <ChevronRight
                                aria-hidden="true"
                                className={cn(
                                  "size-3.5 shrink-0 transition-transform motion-reduce:transition-none",
                                  isGroupExpanded && "rotate-90",
                                )}
                              />
                              <span className="truncate">{group.label}</span>
                              <span className="ml-auto shrink-0 tabular-nums opacity-50">
                                {group.items.length}
                              </span>
                            </Navigation.Item>

                            {isGroupExpanded ? (
                              <div className="pl-3" id={`${group.id}-items`}>
                                {group.items.map((table) =>
                                  renderTableItem(table, -1),
                                )}
                              </div>
                            ) : null}
                          </div>
                        );
                      })
                    ) : (
                      tables.map((table, index) =>
                        renderTableItem(table, index),
                      )
                    )
                  ) : (
                    <Navigation.Item>
                      {tableSearchActive
                        ? "No matching tables"
                        : "No tables found"}
                    </Navigation.Item>
                  )}
                </>
              )}
            </div>
          </Navigation.Section>
        </>
      ) : null}



          <Navigation.CollapsibleSection
            isExpanded={utilitiesSectionUiState.isExpanded}
            onToggle={() => {
              setUtilitiesSectionUiState((previous) => ({
                isExpanded: !previous.isExpanded,
              }));
            }}
            sectionKey="utilities"
            title="Utilities"
          >
            <Navigation.Item
              asChild
              isActive={viewParam === "schema"}
              className={navigationItemClasses}
              wrapChildrenInSpan={false}
            >
              <a
                href={createUrl({
                  schemaParam,
                  viewParam: "schema",
                })}
                className="flex w-full items-center gap-2"
              >
                <Network
                  aria-hidden="true"
                  className="size-3.5 shrink-0 opacity-70"
                />
                <span className="truncate">Visualizer</span>
              </a>
            </Navigation.Item>
            {hasQueryInsights && (
              <Navigation.Item
                asChild
                isActive={viewParam === "queries"}
                className={navigationItemClasses}
              >
                <a
                  href={createUrl({
                    schemaParam,
                    viewParam: "queries",
                  })}
                  className="w-full"
                >
                  Queries
                </a>
              </Navigation.Item>
            )}
            <Navigation.Item
              asChild
              isActive={viewParam === "console"}
              className={navigationItemClasses}
              wrapChildrenInSpan={false}
            >
              <a
                href={createUrl({
                  schemaParam,
                  viewParam: "console",
                })}
                className="flex w-full items-center gap-2"
              >
                <SquareTerminal
                  aria-hidden="true"
                  className="size-3.5 shrink-0 opacity-70"
                />
                <span className="truncate">Console</span>
              </a>
            </Navigation.Item>
            <Navigation.Item
              asChild
              isActive={viewParam === "sql"}
              className={navigationItemClasses}
              wrapChildrenInSpan={false}
            >
              <a
                href={createUrl({
                  schemaParam,
                  viewParam: "sql",
                })}
                className="flex w-full items-center gap-2"
              >
                <Database
                  aria-hidden="true"
                  className="size-3.5 shrink-0 opacity-70"
                />
                <span className="truncate">SQL</span>
              </a>
            </Navigation.Item>
            {hasMigrationHistory && (
              <Navigation.Item
                asChild
                isActive={viewParam === "migrations"}
                className={navigationItemClasses}
                wrapChildrenInSpan={false}
              >
                <a
                  href={createUrl({
                    schemaParam,
                    viewParam: "migrations",
                  })}
                  className="flex w-full items-center gap-2"
                  data-testid="navigation-migrations-item"
                >
                  <GitBranch
                    aria-hidden="true"
                    className="size-3.5 shrink-0 opacity-70"
                  />
                  <span className="truncate">Migrations</span>
                </a>
              </Navigation.Item>
            )}
          </Navigation.CollapsibleSection>


      {hasStreamsServer && (
        <Navigation.CollapsibleSection
        
          itemCount={streams.length}
          isExpanded={streamsSectionUiState.isExpanded}
          onRefresh={() => void refetchStreams()}
          onToggle={() => {
            setStreamsSectionUiState((previous) => ({
              isExpanded: !previous.isExpanded,
            }));
          }}
          refreshAriaLabel="Refresh streams"
          sectionKey="streams"
          title="Streams"
          
        >
          {isStreamsLoading ? (
            Array(2)
              .fill(null)
              .map((_, index) => (
                <Navigation.Item key={index} wrapChildrenInSpan={false}>
                  <Skeleton className="h-3 w-full" />
                </Navigation.Item>
              ))
          ) : hasStreamsError ? (
            <Navigation.Item>Streams unavailable</Navigation.Item>
          ) : streams.length > 0 ? (
            streams.map((stream) => (
              <Navigation.Item
                key={stream.name}
                asChild
                className={navigationItemClasses}
                isActive={
                  viewParam === "stream" && streamParam === stream.name
                }
                wrapChildrenInSpan={false}
              >
                <a
                  href={createUrl({
                    streamParam: stream.name,
                    viewParam: "stream",
                  })}
                  className="w-full truncate"
                  onClick={(event) => {
                    if (
                      event.button !== 0 ||
                      event.altKey ||
                      event.ctrlKey ||
                      event.metaKey ||
                      event.shiftKey
                    ) {
                      return;
                    }

                    event.preventDefault();
                    selectStream(stream.name);
                  }}
                >
                  {stream.name}
                </a>
              </Navigation.Item>
            ))
          ) : (
            <Navigation.Item>No streams found</Navigation.Item>
          )}
        </Navigation.CollapsibleSection>
      )}

      <button
        aria-label="Resize navigation"
        className={cn(
          "absolute inset-y-0 right-0 flex w-3 cursor-col-resize touch-none items-stretch justify-center outline-none",
          isNavigationResizing && "bg-foreground/5",
        )}
        data-testid="navigation-resize-handle"
        onKeyDown={handleResizeKeyDown}
        onPointerDown={handleResizePointerDown}
        type="button"
      />
    </div>
  );
}

const Section = ({
  children,
  className,
  itemCount,
  onRefresh,
  refreshAriaLabel,
  sectionKey,
  title,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & {
  itemCount?: number;
  onRefresh?: () => void;
  refreshAriaLabel?: string;
  sectionKey: "tables";
  title: string;
}) => {
  return (
    <div
      className={cn("relative", className)}
      data-testid={`navigation-section-${sectionKey}`}
      {...props}
    >
      <div className="sticky top-0 z-10 flex min-h-6 items-center gap-1  bg-background/95 px-4 pt-3 pb-2 backdrop-blur-sm">
        <Table2 size={16} className="shrink-0 text-muted-foreground/60" />
        <h2 className="min-w-0 grow truncate text-sm font-medium">
          {title}
          {typeof itemCount === "number" ? (
            <span className="ml-1 font-normal text-muted-foreground tabular-nums">
              ({itemCount})
            </span>
          ) : null}
        </h2>
        {onRefresh && refreshAriaLabel ? (
          <button
            aria-label={refreshAriaLabel}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-sm text-muted-foreground/70 transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            onClick={onRefresh}
            type="button"
          >
            <RefreshCw size={14} />
          </button>
        ) : null}
      </div>
      <nav aria-label={title} className="flex flex-col gap-px p-2 -mt-2 pb-3">
        {children}
      </nav>
    </div>
  );
};

const CollapsibleSection = ({
  children,
  className,
  isExpanded,
  itemCount,
  onRefresh,
  onToggle,
  refreshAriaLabel,
  sectionKey,
  title,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & {
  isExpanded: boolean;
  itemCount?: number;
  onRefresh?: () => void;
  onToggle: () => void;
  refreshAriaLabel?: string;
  sectionKey: "streams" | "utilities";
  title: string;
}) => {
  return (
    <div
      className={cn("relative", className)}
      data-expanded={isExpanded ? "true" : "false"}
      data-testid={`navigation-section-${sectionKey}`}
      {...props}
    >
      <div className="sticky top-0 z-10 flex min-h-6 items-center gap-1 bg-background/95 px-3 pt-2 pb-4 backdrop-blur-sm -mt-2 border-t border-border/60">
        <button
          aria-controls={`navigation-${sectionKey}-items`}
          aria-expanded={isExpanded}
          className="flex min-w-0 flex-1 items-center gap-1 rounded-sm px-1 py-0.5 text-left transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          onClick={onToggle}
          type="button"
        >
          <ChevronRight
            aria-hidden="true"
            className={cn(
              "size-3.5 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none",
              isExpanded && "rotate-90",
            )}
          />
          <h2 className="min-w-0 truncate text-sm font-medium">
            {title}
            {typeof itemCount === "number" ? (
              <span className="ml-1 font-normal text-muted-foreground tabular-nums">
                ({itemCount})
              </span>
            ) : null}
          </h2>
        </button>
        {isExpanded && onRefresh && refreshAriaLabel ? (
          <button
            aria-label={refreshAriaLabel}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-sm text-muted-foreground/70 transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            onClick={onRefresh}
            type="button"
          >
            <RefreshCw size={14} />
          </button>
        ) : null}
      </div>
      {isExpanded ? (
        <nav
          aria-label={title}
          className="flex flex-col gap-px p-2 pb-3"
          id={`navigation-${sectionKey}-items`}
        >
          {children}
        </nav>
      ) : null}
    </div>
  );
};

const Item = ({
  className,
  asChild = false,
  isActive,
  size,
  children,
  wrapChildrenInSpan = true,
  ...props
}: React.ComponentProps<"button"> & {
  asChild?: boolean;
  isActive?: boolean;
  size?: "default" | "sm";
  wrapChildrenInSpan?: boolean;
}) => {
  const Comp = asChild ? Slot : "button";

  return (
    <Comp
      data-sidebar="menu-button"
      data-size={size}
      data-active={isActive}
      className={cn(
        "py-1.5 px-2 text-sm font-medium rounded-md flex gap-2 items-center border border-transparent bg-transparent",
        className,
      )}
      {...props}
    >
      {wrapChildrenInSpan && !asChild ? (
        <span className="truncate">{children}</span>
      ) : (
        children
      )}
    </Comp>
  );
};

const SchemaSelector = () => {
  const {
    data: introspection,
    hasResolvedIntrospection,
    isFetching,
  } = useIntrospection();
  const { schemaParam, setSchemaParam, setTableParam } = useNavigation();

  // Extract schema names from introspection data
  const schemaNames = Object.keys(introspection.schemas || {});
  const isInitialIntrospectionLoad = isFetching && !hasResolvedIntrospection;

  return (
    <div className="flex items-center gap-1 px-4 pt-4 mb-1">
      <Select
        value={schemaParam}
        onValueChange={(schemaParam) => {
          const schema = introspection.schemas[schemaParam ?? ""];
          const tableParam = Object.keys(schema?.tables ?? {})[0] ?? null;
          void setSchemaParam(schemaParam);
          void setTableParam(tableParam);
        }}
      >
        <SelectTrigger className="text-xs mb-2" label="Schema">
          <SelectValue placeholder="Select schema" />
        </SelectTrigger>
        <SelectContent>
          {isInitialIntrospectionLoad ? (
            <SelectItem value="loading">Loading schemas...</SelectItem>
          ) : schemaNames.length > 0 ? (
            schemaNames.map((schema) => (
              <SelectItem key={schema} value={schema} className="text-xs">
                {schema}
              </SelectItem>
            ))
          ) : (
            <SelectItem value="no-schemas">No schemas found</SelectItem>
          )}
        </SelectContent>
      </Select>
    </div>
  );
};

Navigation.CollapsibleSection = CollapsibleSection;
Navigation.Item = Item;
Navigation.SchemaSelector = SchemaSelector;
Navigation.Section = Section;
