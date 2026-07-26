# Host Extensions

Studio is consumed as a package and embedded into surfaces that own routing, authentication,
tenancy and connection selection. Those hosts occasionally need Studio to expose something —
a place to render their own control, or a signal about Studio's internal state.

This document describes the deliberately small set of extension points that exist for that,
and the rules that keep them from becoming a back door for embedder-specific behaviour.

## Rules

1. **Extension points are generic.** A slot accepts opaque content; a reporter describes
   Studio's own state. Neither names a concept that belongs to one embedder.
2. **Extension points are optional and additive.** An existing consumer that passes only an
   adapter keeps working with no configuration change.
3. **Studio never inspects host content.** A `ReactNode` handed to Studio is rendered, not
   parsed, measured for meaning, or branched on.
4. **Prefer the existing public API.** A new extension point is justified only when
   adapters, `customPayload`, theming and the existing props genuinely cannot express the
   integration.

## Package favicon

`prisma-studio-next` ships `favicon.ico` at the package root and exports it as
`prisma-studio-next/favicon.ico`. Host CLIs and shells SHOULD copy that file into
their served static assets (or link it from `node_modules`) so Studio tabs use the Studio
icon without each host inventing its own. Studio itself does not inject a document favicon
into host pages.

## `StudioProps.headerEndContent`

An optional `ReactNode` rendered at the end of **every** Studio header, in its own region
(`data-testid="studio-header-host-controls"`), separate from the view-owned `endContent`
region that `SqlView`, `SchemaView`, `ActiveTableView` and others populate.

```tsx
<Studio adapter={adapter} headerEndContent={<ConnectionPicker />} />
```

**Why it exists.** A host that owns which database Studio is pointed at needs that control
to be visible and consistent across views. Without a slot the alternatives are worse: fork
every view component, or render a separate bar outside Studio that duplicates its header
styling and visual language.

**Why it is in the header rather than a new region.** `StudioHeader` already had an
`endContent` region and is rendered by every view, so the slot adds no new layout concept.
Host content sits before view content so a view's primary action stays closest to the
content it acts on.

**Contract notes.**

- Memoise the node. It passes straight through context, so a fresh element identity on every
  host render re-renders every Studio header.
- The slot does **not** reset database-bound state. A host switching the underlying database
  must also pass a new `adapter`; that is what clears in-flight requests, cached rows and
  query state.
- The wrapper is omitted entirely when no host content is provided (including `null`,
  `undefined`, empty strings, and empty fragments), so hidden shards menus or other
  placeholders cannot reserve flex gap before the theme control.
- Trailing header actions (host controls, view `endContent`, theme toggle) share one
  `gap-3` cluster so spacing stays even when some slots are absent.

## `StudioProps.onPendingChangesChange`

Reports Studio's unsaved local edits: rows staged for insert and edits staged for update
that have not been committed.

```tsx
<Studio
  adapter={adapter}
  onPendingChangesChange={({ hasPendingChanges }) => setDirty(hasPendingChanges)}
/>
```

**Why it exists.** Staged edits live only in the browser until the user commits them. Any
host that can take the user away from a Studio session — closing a tab, navigating within a
larger application, or switching the database Studio is pointed at — needs to know, or it
will silently discard work. Only Studio knows this state; there is no way to observe it from
outside.

**Implementation.** `ui/studio/studio-pending-changes.ts` subscribes to the table UI state
collection imperatively rather than through `useLiveQuery`. Staged edits change on every
keystroke, and turning that into provider state would re-render the entire Studio tree while
a user types. The callback fires only when the summary actually changes, and receives a
zeroed summary when Studio unmounts so a host is never left believing work is outstanding.

The subscription is skipped entirely when no host passes the prop.

**What it does not do.** It does not offer to commit the changes. Committing staged rows is a
per-table action with its own validation and error handling; an imperative "save everything"
handle would be neither generic nor safe, and would hide failures from the user. Hosts should
send the user back to their edits, or ask them to discard explicitly.

## `StudioProps.tableGrouping`

Groups the navigation table list by the leading word table names share. A single boolean,
off by default.

**Why it is one boolean and not an options object.** The obvious design offers
`minGroupSize`, `labels`, `acronyms` and exclusion rules. That design pushes the work back
onto every project and, worse, invites a built-in vocabulary of prefixes to make the defaults
feel smart. Any such list encodes one product's domain language and is wrong, or actively
misleading, for the next: a table named `PosLine` is point-of-sale in one schema and a
position in another. Studio has no basis for deciding.

So the implementation observes rather than interprets. A group exists only because two or
more tables in *this* schema were seen to start with the same word, and its label is that
word exactly as the schema wrote it - `HRM` for `HRMEmployee`, `Hrm` for `HrmEmployee`. The
only transformation is capitalising the first letter of an all-lower-case token, which is a
heading convention rather than a claim about meaning.

**Consequences that keep it honest.**

- Nothing is ever hidden. Tables with no shared prefix go to `Other`.
- A schema with no repeated prefixes returns no groups at all, and the caller renders its
  normal flat list. One `Other` group around everything would be a flat list with extra
  furniture.
- Grouping is suspended during search, so results are never inside a collapsed group. This
  also keeps the existing keyboard highlighting exact, since it addresses tables by index in
  the flat filtered list.
- The minimum group size is an internal constant, not a setting. Two is the value that makes
  the concept meaningful; exposing it would be a knob with no good reason to turn.

The logic lives in `ui/studio/studio-table-grouping.ts` and is pure, so it is tested directly
against realistic and deliberately unfamiliar naming conventions.

**Demo coverage.** `demo/ppg-dev` enables `tableGrouping` and extends `seed-database.ts` with
shared-prefix tables in more than one schema (`billing_*` / `support_*` / `inventory_*` in
`public`, `shipping_*` in `test_app`) while keeping ungrouped tables and the existing
`public` / `test_app` coverage. Those names are fixtures for observing the algorithm; they
are not a Studio-owned domain vocabulary.

## Not extension points

For reference, these needs are already served and should not grow new APIs:

- **Per-request host context** (auth tokens, tenant IDs, connection selectors) — use
  `createStudioBFFClient`'s `customHeaders` and `customPayload`.
- **Connection switching** — pass a new `adapter`. Studio already clears connection-bound
  state when the adapter changes.
- **Visual integration** — use `theme`, which accepts a parsed theme object or a shadcn CSS
  string. Appearance mode (light / dark / system) is owned by Studio's persisted `themeMode`
  and exposed in the header theme menu plus the command palette; hosts should not add a
  second theme store.
- **Observability** — use `onEvent`.
