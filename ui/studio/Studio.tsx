import { JSX } from "react";

import type { Adapter, AdapterError, Query } from "../../data";
import type { StudioLlm } from "../../data/llm";
import type { IntrospectionErrorState } from "../hooks/use-introspection";
import { useIntrospection } from "../hooks/use-introspection";
import { useNavigation } from "../hooks/use-navigation";
import { CustomTheme } from "../hooks/use-theme";
import { cn } from "../lib/utils";
import { StudioCommandPaletteProvider } from "./CommandPalette";
import { StudioContextProvider, useStudio } from "./context";
import { IntrospectionStatusNotice } from "./IntrospectionStatusNotice";
import { Navigation } from "./Navigation";
import type { StudioPendingChanges } from "./studio-pending-changes";
import { StudioHeader } from "./StudioHeader";
import { ConsoleView } from "./views/console/ConsoleView";
import { MigrationsView } from "./views/migrations/MigrationsView";
import { QueriesView } from "./views/queries/QueriesView";
import { SchemaView } from "./views/schema/SchemaView";
import { SqlView } from "./views/sql/SqlView";
import { StreamView } from "./views/stream/StreamView";
import { ActiveTableView } from "./views/table/ActiveTableView";
import { BasicView, ViewProps } from "./views/View";

export type StudioLaunchedEventBase = {
  name: "studio_launched";
  payload: {
    embeddingType?: string;
    vendorId?: string;
    tableCount: number;
  };
};

export type StudioOperationErrorEventBase = {
  name: "studio_operation_error";
  payload: {
    operation: string;
    query: Query<unknown> | undefined;
    error: AdapterError;
  };
};

export type StudioOperationSuccessEventBase = {
  name: "studio_operation_success";
  payload: {
    operation: string;
    query: Query<unknown>;
    error: undefined;
  };
};

export type StudioOperationEventBase =
  | StudioOperationSuccessEventBase
  | StudioOperationErrorEventBase;
export type StudioOperationEvent = StudioOperationEventBase & {
  eventId: string;
  timestamp: string;
};

export type StudioEventBase =
  | StudioLaunchedEventBase
  | StudioOperationEventBase;
export type StudioEvent = StudioEventBase & {
  eventId: string;
  timestamp: string;
};

export interface StudioProps {
  adapter: Adapter;
  hasDatabase?: boolean;
  /**
   * Optional host-owned controls rendered at the end of every Studio header.
   *
   * This is a generic extension point for embedders that own routing,
   * tenancy or connection selection around Studio. Studio renders the node
   * as-is and never inspects or interprets it, so the same slot can hold a
   * connection picker, an environment badge or any other host affordance.
   *
   * The node should be memoised by the host: it is passed straight through
   * React context, so a new element identity on every render will re-render
   * every Studio header.
   *
   * Changing this prop does not reset database-bound state. Hosts that switch
   * the underlying database must also pass a new `adapter`, which is what
   * clears in-flight requests, cached rows and query state.
   */
  headerEndContent?: React.ReactNode;
  llm?: StudioLlm;
  onEvent?: (error: StudioEvent) => void;
  /**
   * Called when Studio's unsaved local edits change.
   *
   * Reports rows staged for insert and edits staged for update that have not
   * been committed. Hosts use it to prompt before an action would discard that
   * work - closing a tab, navigating away, or switching the database Studio is
   * pointed at.
   *
   * The callback fires only when the summary changes, not on every keystroke,
   * and receives a zeroed summary when Studio unmounts.
   */
  onPendingChangesChange?: (pendingChanges: StudioPendingChanges) => void;
  streamsUrl?: string;
  /**
   * Groups the navigation table list by detected name prefix.
   *
   * A single switch: off by default, in which case the sidebar keeps its
   * existing flat, alphabetical list. There is nothing else to configure.
   *
   * When on, Studio reads the schema's own table names and groups those that
   * share a leading word, so `AccountingVoucher` and `AccountingJournalEntry`
   * end up under `Accounting`. Labels are taken verbatim from the names, so no
   * assumption is made about what any prefix means; a schema using unfamiliar
   * or non-English conventions groups just as well. Tables with no shared
   * prefix are collected under `Other` rather than hidden, and a schema with no
   * repeated prefixes at all simply stays flat.
   *
   * Grouping is suspended while a table search is active, so results are never
   * buried inside a collapsed group.
   */
  tableGrouping?: boolean;
  /**
   * Custom theme configuration or CSS string from shadcn
   * Supports both parsed theme object and raw CSS string
   */
  theme?: CustomTheme | string;
}

/**
 * Main Studio component that provides database visualization and management
 */
export function Studio(props: StudioProps) {
  const {
    adapter,
    hasDatabase = true,
    headerEndContent,
    llm,
    onEvent,
    onPendingChangesChange,
    streamsUrl,
    tableGrouping,
    theme,
  } = props;

  if (!adapter) {
    console.error("No adapter provided to Studio component");
    return <div>Error: No adapter provided</div>;
  }

  return (
    <StudioContextProvider
      adapter={adapter}
      hasDatabase={hasDatabase}
      headerEndContent={headerEndContent}
      llm={llm}
      onPendingChangesChange={onPendingChangesChange}
      tableGrouping={tableGrouping}
      onEvent={onEvent}
      streamsUrl={streamsUrl}
      theme={theme}
    >
      <StudioContent />
    </StudioContextProvider>
  );
}

const views: Record<string, (props: ViewProps) => JSX.Element | null> = {
  schema: SchemaView,
  table: ActiveTableView,
  queries: QueriesView,
  stream: StreamView,
  console: ConsoleView,
  sql: SqlView,
  migrations: MigrationsView,
  default: BasicView,
};

function StudioContent() {
  const { hasDatabase, isNavigationOpen, streamsUrl } = useStudio();
  const {
    metadata: { activeTable },
    viewParam,
  } = useNavigation();
  const { errorState, hasResolvedIntrospection, isRefetching, refetch } =
    useIntrospection();

  const containerClasses = cn(
    "flex min-w-0 max-w-full flex-col w-full h-full min-h-0 overflow-hidden font-sans",
  );

  const View = views[viewParam ?? "default"] ?? BasicView;
  const shouldShowStartupIntrospectionRecovery =
    hasDatabase &&
    viewParam === "table" &&
    activeTable == null &&
    errorState != null &&
    !hasResolvedIntrospection;
  const shouldShowDatabaseUnavailableView =
    !hasDatabase && viewParam !== "stream";

  return (
    <div
      className="ps min-h-0 min-w-0 max-w-full overflow-hidden"
      data-testid="studio-root"
      style={{ width: "100%", height: "100%" }}
    >
      <StudioCommandPaletteProvider>
        <div className={containerClasses}>
          <div
            className="relative flex h-full min-h-0 w-full min-w-0 gap-0 overflow-hidden rounded-lg bg-background"
            data-testid="studio-shell"
          >
            {isNavigationOpen && <Navigation />}

            <div
              className="flex h-full min-h-0 min-w-0 flex-1 flex-col self-stretch overflow-hidden rounded-lg bg-secondary p-px"
              data-testid="studio-main-pane"
            >
              {shouldShowStartupIntrospectionRecovery ? (
                <StartupIntrospectionRecoveryView
                  errorState={errorState}
                  isRetrying={isRefetching}
                  onRetry={() => void refetch()}
                />
              ) : shouldShowDatabaseUnavailableView ? (
                <DatabaseUnavailableView
                  hasStreamsServer={typeof streamsUrl === "string"}
                />
              ) : (
                <View />
              )}
            </div>
          </div>
        </div>
      </StudioCommandPaletteProvider>
    </div>
  );
}

function DatabaseUnavailableView(props: { hasStreamsServer: boolean }) {
  const description = props.hasStreamsServer
    ? "This Studio session was started without a database URL. Select a stream from the sidebar to browse stream data."
    : "This Studio session was started without a database URL.";

  return (
    <div className="flex h-full min-h-0 flex-col bg-background">
      <StudioHeader />
      <div className="flex flex-1 items-center justify-center px-6 py-10 text-sm text-muted-foreground">
        {description}
      </div>
    </div>
  );
}

function StartupIntrospectionRecoveryView(props: {
  errorState: IntrospectionErrorState;
  isRetrying: boolean;
  onRetry: () => void;
}) {
  const { errorState, isRetrying, onRetry } = props;

  return (
    <div className="flex h-full min-h-0 flex-col bg-background">
      <StudioHeader />
      <div className="flex flex-1 items-center justify-center p-6">
        <IntrospectionStatusNotice
          className="w-full max-w-2xl"
          description="Studio could not load schema and table metadata. Retry after checking database permissions or connectivity."
          isRetrying={isRetrying}
          message={errorState.message}
          onRetry={onRetry}
          queryPreview={errorState.queryPreview}
          source={errorState.adapterSource}
          title="Could not load schema metadata"
        />
      </div>
    </div>
  );
}
