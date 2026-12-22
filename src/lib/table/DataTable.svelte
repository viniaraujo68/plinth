<script lang="ts" generics="T">
  import { BROWSER } from "esm-env";
  import type { Snippet } from "svelte";
  import type { Attachment } from "svelte/attachments";
  import type { ClassValue } from "svelte/elements";
  import Paginator, { type PaginatorLabels } from "../components/Paginator.svelte";
  import Select from "../components/Select.svelte";
  import ColumnMenu from "./ColumnMenu.svelte";
  import Skeleton from "../components/Skeleton.svelte";
  import FilterBar from "./FilterBar.svelte";
  import type { FilterLabels } from "./filter-labels.js";
  import {
    columnWidth,
    isColumnResizable,
    releaseColumnWidths,
    minWidthOf,
    pinColumnWidths,
    readColumnState,
    setColumnWidth,
    visibleColumns,
    writeColumnState,
  } from "./columns.js";
  import { emptyFilter, filterableColumns, filterRows } from "./filter.js";
  import { ariaSort, cellText, nextSort, sortRows } from "./sort.js";
  import type { Column, ColumnState, FilterGroup, SortDirection, SortState } from "./types.js";

  interface Props {
    rows: readonly T[];
    columns: Column<T>[];
    /** Identity of a row, so re-sorting moves the existing markup instead of rebuilding it. */
    rowKey: (row: T) => string | number;
    /**
     * The order the table is in. Bindable and defaulted, so it is uncontrolled when passed as a
     * plain value — an initial sort — and controlled the moment a caller writes `bind:sort`.
     */
    sort?: SortState;
    /** Collation locale for string columns. Defaults to the runtime's. */
    locale?: string;
    onRowClick?: (row: T) => void;
    /** Shown in place of the rows when there are none. */
    empty?: Snippet;
    /**
     * Replaces the label/value pairs in card form, for rows that read better as a shape than as a
     * list. Never rendered in table form, so a cell snippet and this one do not compete.
     *
     * The second argument is the row's 0-based position in the order currently rendered, so a
     * rank or a medal can follow the sort without the caller re-deriving it. A snippet declared
     * with one parameter stays assignable and simply ignores it.
     */
    card?: Snippet<[T, number]>;
    /** Accessible name of the table. A prop because the library ships no translations. */
    label?: string;
    /**
     * Accessible name for a sortable header's control, given the column — `Sort by Elevation`
     * rather than `Elevation`. Absent by default, which leaves the button named by its own label.
     * A function, and not a string, because the wording is per column and the library ships no
     * translations.
     */
    sortLabel?: (column: Column<T>) => string;
    /**
     * Replaces the card form's strip of sort pills with one control: a select of the sortable
     * columns, named by this text, and a button beside it that flips the direction. A strip of a
     * dozen pills pushes the first card below the fold on a phone; one select does not. Absent by
     * default, which keeps the pills. Table form is untouched either way.
     */
    sortMenuLabel?: string;
    /** Names the direction button of the sort menu for a screen reader, given the current direction. */
    sortDirectionLabel?: (direction: SortDirection) => string;
    /**
     * Goes on the `<table>` itself, next to daisyUI's `table`. Density and zebra striping are
     * `table-sm` and `table-zebra` — classes the framework already has, so they are not re-exposed
     * here as props that could only spell them differently.
     */
    class?: ClassValue;
    /**
     * Rendered in a bar above the table, at its start — the place for the controls that change
     * what the table shows, so they sit with it instead of floating somewhere above it. The
     * columns menu, when there is one, takes the other end of the same bar.
     */
    toolbar?: Snippet;
    /**
     * How the reader arranged the columns: order, visibility and dragged widths. Bindable and
     * defaulted like `sort`: leave it out and the table keeps the arrangement to itself, bind it
     * to read it back or to share it between tables. `undefined` means "as the columns declare".
     */
    columnState?: ColumnState;
    /**
     * Remembers `columnState` in `localStorage` under this key, so the reader's arrangement
     * survives a reload. The stored state is read after the first render, not during it: a table
     * rendered on the server has no storage to read, and changing the markup before hydration
     * finished would tear it — so a stored layout lands one frame late instead. A stored state
     * takes precedence over the `columnState` a parent passes in, since it is the reader's own
     * later choice.
     */
    storageKey?: string | null;
    /**
     * Lets the reader drag a header's right edge to resize its column, double-click the edge to
     * hand the column back to its content, or focus the edge and use the arrow keys. Only the
     * column being resized changes: the first resize pins every other column at the width it has
     * on screen, and from then on the rest of the table slides, scrolling inside its box when the
     * columns outgrow it. Columns opt out one by one with `resizable: false`; widths only apply
     * to the table form, never to cards.
     */
    resizable?: boolean;
    /**
     * Turns on the columns menu, as the text of its trigger. The menu shows and hides columns and
     * puts them in another order; a prop rather than a default because the library ships no
     * translations, and the menu has nothing to be called without it.
     */
    columnsLabel?: string;
    /** The menu's action that forgets the reader's arrangement, widths included. */
    resetColumnsLabel?: string;
    /** Names the menu's step buttons for a screen reader — "Move Year up" rather than "↑". */
    moveColumnLabel?: (column: Column<T>, direction: "up" | "down") => string;
    /** Names a column's resize handle for a screen reader. */
    resizeLabel?: (column: Column<T>) => string;
    filters?: FilterGroup;
    filterBar?: boolean;
    filterGroups?: boolean;
    filterLabels?: Partial<FilterLabels>;
    loading?: boolean;
    loadingRows?: number;
    loadingLabel?: string;
    error?: unknown;
    errorState?: Snippet<[unknown, (() => void) | undefined]>;
    errorLabel?: string;
    retryLabel?: string;
    onRetry?: () => void;
    pageSize?: number;
    page?: number;
    pageSizes?: number[];
    paginatorLabels?: Partial<PaginatorLabels>;
  }

  let {
    rows,
    columns,
    rowKey,
    sort = $bindable(),
    locale,
    onRowClick,
    empty,
    card,
    label,
    sortLabel,
    sortMenuLabel,
    sortDirectionLabel = (direction) => (direction === "asc" ? "Ascending" : "Descending"),
    class: className,
    toolbar,
    columnState = $bindable(),
    storageKey = null,
    resizable = false,
    columnsLabel,
    resetColumnsLabel = "Reset columns",
    moveColumnLabel = (column, direction) => `Move ${column.label} ${direction}`,
    resizeLabel = (column) => `Resize ${column.label}`,
    filters = $bindable(emptyFilter()),
    filterBar = true,
    filterGroups = true,
    loading = false,
    loadingRows = 5,
    loadingLabel = "Loading…",
    error,
    errorState,
    errorLabel = "The rows could not be loaded.",
    retryLabel = "Try again",
    onRetry,
    filterLabels,
    pageSize = $bindable(),
    page = $bindable(1),
    pageSizes,
    paginatorLabels,
  }: Props = $props();

  const filtered = $derived(filterRows(rows, columns, filters));

  const sorted = $derived.by(() => {
    const column = columns.find((candidate) => candidate.key === sort?.key);
    if (!sort || !column) return filtered;
    return sortRows(filtered, column, sort.direction, locale);
  });

  const totalPages = $derived(
    pageSize === undefined ? 1 : Math.max(1, Math.ceil(sorted.length / pageSize)),
  );
  const currentPage = $derived(Math.min(Math.max(1, Math.floor(page)), totalPages));
  const offset = $derived(pageSize === undefined ? 0 : (currentPage - 1) * pageSize);
  const visible = $derived(
    pageSize === undefined ? sorted : sorted.slice(offset, offset + pageSize),
  );

  const showFilterBar = $derived(filterBar && filterableColumns(columns).length > 0);

  const failed = $derived(error !== undefined && error !== null && error !== false);
  const placeholders = $derived(
    loading && !failed && visible.length === 0 ? Math.max(1, loadingRows) : 0,
  );

  const onFiltersChange = (next: FilterGroup) => {
    filters = next;
    page = 1;
  };

  const onPageSizeChange = (size: number) => {
    pageSize = size;
    page = 1;
  };

  const shown = $derived(visibleColumns(columns, columnState));
  const sized = $derived(shown.some((column) => columnWidth(column, columnState) !== undefined));
  const span = $derived(shown.length + (sized ? 1 : 0));
  let resizing = $state<string | undefined>();
  let table = $state<HTMLTableElement>();
  const hasBar = $derived(toolbar !== undefined || columnsLabel !== undefined || showFilterBar);

  let restored = $state(false);

  $effect(() => {
    if (!storageKey) return;
    const stored = readColumnState(storageKey);
    if (stored) columnState = stored;
    restored = true;
  });

  $effect(() => {
    if (!storageKey || !restored) return;
    writeColumnState(storageKey, columnState);
  });

  /**
   * The box a width applies to: the header's content, not its padding. To the fraction of a pixel
   * the browser laid it out at, so pinning a column at this width does not move it.
   */
  const contentWidth = (header: HTMLElement) => {
    const style = getComputedStyle(header);
    const around = ["paddingLeft", "paddingRight", "borderLeftWidth", "borderRightWidth"] as const;
    return around.reduce(
      (width, side) => width - parseFloat(style[side]),
      header.getBoundingClientRect().width,
    );
  };

  /* A table nobody resized yet is laid out by the browser, which shares the box between the
     columns. The first resize takes that layout as it stands and writes it down as widths, so the
     one column the reader is moving is the only thing that moves — left to the browser, every
     other column would fall back to its content the moment one of them had a width. A header
     that is not rendered, as one a responsive class hides, has no layout to write down. */
  const pinColumns = () => {
    if (sized || !table) return;
    const headers = table.querySelectorAll<HTMLElement>("thead th");
    columnState = pinColumnWidths(
      columnState,
      Object.fromEntries(
        shown.flatMap((column, index) => {
          const header = headers[index];
          return header.offsetWidth > 0 ? [[column.key, contentWidth(header)] as const] : [];
        }),
      ),
    );
  };

  /* `from` is the width the resize starts at. A column the browser laid out narrower than its
     minimum is not pushed out to it by a resize that only meant to touch it. */
  const resizeTo = (column: Column<T>, width: number | null, from = Infinity) => {
    const next = setColumnWidth(
      columnState,
      column.key,
      width === null ? null : Math.max(width, Math.min(minWidthOf(column), from)),
    );
    columnState = width === null ? releaseColumnWidths(columns, next) : next;
  };

  /* Pointer capture keeps the moves coming to the handle while the pointer wanders over other
     headers, off the table, or outside the window; without it a fast drag drops the column the
     moment the pointer overtakes the edge. */
  const startResize = (event: PointerEvent, column: Column<T>) => {
    if (event.button !== 0) return;
    const handle = event.currentTarget as HTMLElement;
    const header = handle.closest("th");
    if (!header) return;
    event.preventDefault();

    const origin = event.clientX;
    const start = contentWidth(header);
    try {
      handle.setPointerCapture(event.pointerId);
    } catch {
      // A pointer the browser no longer tracks cannot be captured; the drag still works for as
      // long as the pointer stays over the handle.
    }

    const onMove = (move: PointerEvent) => {
      resizing = column.key;
      pinColumns();
      resizeTo(column, start + move.clientX - origin, start);
    };
    const onEnd = () => {
      resizing = undefined;
      handle.removeEventListener("pointermove", onMove);
      handle.removeEventListener("pointerup", onEnd);
      handle.removeEventListener("pointercancel", onEnd);
    };
    handle.addEventListener("pointermove", onMove);
    handle.addEventListener("pointerup", onEnd);
    handle.addEventListener("pointercancel", onEnd);
  };

  const RESIZE_STEP = 16;
  const RESIZE_STEP_LARGE = 64;

  const onResizeKey = (event: KeyboardEvent, column: Column<T>) => {
    const header = (event.currentTarget as HTMLElement).closest("th");
    if (!header) return;
    const step = event.shiftKey ? RESIZE_STEP_LARGE : RESIZE_STEP;
    const current = columnWidth(column, columnState) ?? contentWidth(header);
    const steps: Record<string, number | null> = {
      ArrowLeft: current - step,
      ArrowRight: current + step,
      Home: null,
    };
    if (!(event.key in steps)) return;

    const width = steps[event.key];
    if (width !== null) pinColumns();
    resizeTo(column, width, current);
    event.preventDefault();
  };

  const isSortable = (column: Column<T>) => column.sortable !== false;

  const uid = $props.id();
  const sortMenuId = `plinth-sort-menu-${uid}`;
  const sortOptions = $derived(
    columns.filter(isSortable).map((column) => ({ value: column.key, label: column.label })),
  );

  const pickSort = (key: string | null) => {
    const column = columns.find((candidate) => candidate.key === key);
    if (!column || column.key === sort?.key) return;
    sort = nextSort(undefined, column);
  };

  const flipSort = () => {
    if (sort) sort = { key: sort.key, direction: sort.direction === "asc" ? "desc" : "asc" };
  };
  const alignOf = (column: Column<T>) => column.align ?? (column.numeric ? "right" : "left");

  /* The `@container plinth-table` breakpoint below, asked of the viewport: before the table exists
     the viewport is the only width there is to ask. */
  const NARROW_VIEWPORT = "(max-width: 40rem)";

  /**
   * Which of the two renderings a `card` snippet gives each row gets built. `undefined` builds both
   * and leaves the choice to the container query, which is all the server can do with no box to
   * measure; the browser guesses from the viewport and settles on what the stylesheet shows once
   * the table's box is laid out, before it is painted.
   */
  const guessForm = () => {
    if (!BROWSER || !card || typeof matchMedia !== "function") return undefined;
    return matchMedia(NARROW_VIEWPORT).matches ? "card" : "table";
  };
  let form = $state<"card" | "table" | undefined>(guessForm());

  /* Observed instead of the wrapper because it has no height: building the other form resizes the
     wrapper within the same frame, which a ResizeObserver reports as a loop error. Only the first
     answer is applied at once, to fix a wrong guess before the first paint; a later flip waits a
     frame, because the page scrollbar it can add or remove narrows the probe within the same one. */
  const followForm: Attachment<HTMLElement> = (probe) => {
    let settled = false;
    let frame = 0;
    const read = () => {
      const shown = getComputedStyle(probe).getPropertyValue("--plinth-table-form");
      form = shown.trim() === "card" ? "card" : "table";
    };
    const observer = new ResizeObserver(() => {
      if (!settled) {
        settled = true;
        read();
        return;
      }
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(read);
    });
    observer.observe(probe);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  };

  const activate = (row: T) => onRowClick?.(row);

  const onRowKey = (event: KeyboardEvent, row: T) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    activate(row);
  };
</script>

<!--
@component
A sortable table that becomes a list of cards on a narrow screen. Columns are described once, as
data; the rows are ordered in the browser.

Which form shows is decided by a **container query on the table's own wrapper**, so nothing
flashes the wrong layout on the first paint — and because the wrapper is its own container,
dropping the table into a narrow box renders its card form on a desktop, which is how the showcase
shows both at once.

Without a `card` snippet it is one DOM either way: in card form the header row collapses into a
strip of sort pills and each cell prints its column's label beside its value. With one, the card
and the cells are two renderings of a row, and only the one on screen is built. The server builds
both and lets the container query pick; the browser guesses from the viewport, drops the other
form while hydrating, then follows the wrapper's width with a `ResizeObserver`. Switching forms
unmounts the snippets of the form that leaves, so state kept only inside them, such as an
uncontrolled input, does not survive the switch.

Sorting is client-side and stable, so a second sort reads as a tiebreak on the first. Missing
values sort last in both directions. `sort` is bindable: pass a value for an initial order, bind
for a shared or persisted one.

A `cell` or `card` snippet is rendered with the row and, second, the row's 0-based position in the
order on screen — the rank column that has to follow the sort is the reason it is there, and
re-running `sortRows` outside the table is what it replaces. Snippets that take only the row keep
working unchanged.

`sortLabel` names the sort control for a screen reader, from the column — "Sort by Elevation"
rather than "Elevation" — on the header buttons and on the card-form pills alike, since they are
the same element. Left out, the button is named by its own label.

`sortMenuLabel` trades the card form's pills for a select of the sortable columns and a button
that flips the direction — the shape for a table with more sortable columns than a phone can show
as pills above the first card.

The reader can arrange the columns, when the table asks for it. `columnsLabel` adds a menu that
shows, hides and reorders them; `resizable` adds a drag handle to every header's edge; `storageKey`
remembers both across reloads. A resize changes one column and leaves the others where they are:
the table scrolls inside its box once the columns outgrow it, and ends in an empty strip when they
add up to less. All three are off by default, and a column says whether it takes
part — `hideable`, `hiddenByDefault`, `resizable`, `minWidth`. The arrangement is one bindable
`columnState`, stored as overrides of what the columns declare, so adding a column in a later
release neither loses a stored layout nor ends up somewhere nobody put it. Sorting by a column the
reader hid keeps working: the order is about the rows, not about what is on screen.

Columns that declare a `filter` get a chip bar in the table's bar, bound through `filters`; the
rules are applied before the sort, and the same rules drive `filterRows` for a caller that filters
outside the table. `pageSize` pages the filtered, sorted rows with a `Paginator` under the table,
and the position handed to `cell` and `card` stays the row's place in the whole order.

It stays short of a data grid — no virtualization, no saved views. A table that needs those needs a
different component.

```svelte
<DataTable
  {rows}
  columns={[
    { key: "name", label: "Name" },
    { key: "size", label: "Size", numeric: true },
  ]}
  rowKey={(row) => row.id}
  sort={{ key: "size", direction: "desc" }}
/>
```
-->

{#snippet headerBody(column: Column<T>)}
  {#if isSortable(column)}
    <button
      type="button"
      class="plinth-sort"
      aria-label={sortLabel?.(column)}
      onclick={() => (sort = nextSort(sort, column))}
    >
      {column.label}
      <!-- The glyph is decoration; `aria-sort` on the header is what carries the state. -->
      <span class="plinth-arrow" aria-hidden="true">
        {#if sort?.key === column.key}{sort.direction === "asc" ? "↑" : "↓"}{/if}
      </span>
    </button>
  {:else}
    {column.label}
  {/if}
{/snippet}

{#snippet cellBody(column: Column<T>, row: T, index: number)}
  {#if column.cell}{@render column.cell(row, index)}{:else}{cellText(column, row)}{/if}
{/snippet}

{#if hasBar}
  <div class="plinth-table-bar">
    {#if toolbar}
      <div class="plinth-table-toolbar">{@render toolbar()}</div>
    {/if}
    {#if showFilterBar}
      <FilterBar
        class="plinth-table-filters"
        {columns}
        filter={filters}
        onchange={onFiltersChange}
        groups={filterGroups}
        labels={filterLabels}
      />
    {/if}
    {#if columnsLabel !== undefined}
      <div class="plinth-table-columns">
        <ColumnMenu
          {columns}
          layout={columnState}
          onchange={(next) => (columnState = next)}
          label={columnsLabel}
          resetLabel={resetColumnsLabel}
          moveLabel={moveColumnLabel}
        />
      </div>
    {/if}
  </div>
{/if}

<div class="plinth-table-wrap" class:plinth-refreshing={loading && !failed && visible.length > 0}>
  {#if card}
    <div class="plinth-form-probe" aria-hidden="true" {@attach followForm}></div>
  {/if}
  {#if loading && !failed}
    <div class="plinth-table-progress" role="progressbar" aria-label={loadingLabel}></div>
  {/if}
  {#if sortMenuLabel !== undefined}
    <div class="plinth-sort-menu">
      <span id={sortMenuId} class="plinth-sort-menu-label">{sortMenuLabel}</span>
      <Select
        class="plinth-sort-select"
        options={sortOptions}
        value={sort?.key ?? null}
        placeholder={sortMenuLabel}
        aria-labelledby={sortMenuId}
        onchange={pickSort}
      />
      <button
        type="button"
        class="plinth-sort-direction btn btn-square"
        aria-label={sortDirectionLabel(sort?.direction ?? "desc")}
        disabled={!sort}
        onclick={flipSort}
      >
        <span aria-hidden="true">{sort?.direction === "asc" ? "↑" : "↓"}</span>
      </button>
    </div>
  {/if}
  <table
    bind:this={table}
    class={["plinth-table table", className]}
    class:has-card={card !== undefined}
    class:plinth-menu-sorted={sortMenuLabel !== undefined}
    aria-label={label}
    aria-busy={loading}
  >
    <thead>
      <tr>
        {#each shown as column (column.key)}
          {@const width = columnWidth(column, columnState)}
          <th
            scope="col"
            data-align={alignOf(column)}
            class={[
              "plinth-head",
              isSortable(column) && "plinth-sortable",
              sized && width === undefined && "plinth-loose",
              column.class,
            ]}
            aria-sort={isSortable(column) ? ariaSort(sort, column) : undefined}
          >
            <!-- A width is applied to a box inside the cell rather than to the cell: a table cell
                 treats its width as a minimum and grows to fit what it holds, where a block with a
                 width and hidden overflow really is that wide, and the column follows. A column the
                 reader cannot resize keeps its width as a floor instead, since they would have no
                 way to bring back what it cut off. -->
            {#if width !== undefined}
              <div
                class="plinth-fit"
                class:plinth-floor={!isColumnResizable(column)}
                style:--plinth-column-width="{width}px"
              >
                {@render headerBody(column)}
              </div>
            {:else}
              {@render headerBody(column)}
            {/if}
            {#if resizable && isColumnResizable(column)}
              {@const held = width === undefined ? undefined : Math.round(width)}
              <!-- A focusable separator is the ARIA pattern for a splitter the keyboard can move;
                   its value is the width it sets, so a screen reader hears the change. -->
              <span
                class="plinth-resize"
                class:plinth-resizing={resizing === column.key}
                role="separator"
                aria-orientation="vertical"
                aria-label={resizeLabel(column)}
                aria-valuenow={held}
                aria-valuemin={Math.min(minWidthOf(column), held ?? Infinity)}
                tabindex="0"
                onpointerdown={(event) => startResize(event, column)}
                ondblclick={() => resizeTo(column, null)}
                onkeydown={(event) => onResizeKey(event, column)}
              ></span>
            {/if}
          </th>
        {/each}
        {#if sized}
          <th class="plinth-head plinth-filler" aria-hidden="true"></th>
        {/if}
      </tr>
    </thead>

    <tbody>
      {#if failed}
        <tr>
          <td class="plinth-failed" colspan={span}>
            {#if errorState}
              {@render errorState(error, onRetry)}
            {:else}
              <div class="plinth-failed-body" role="alert">
                <span>{errorLabel}</span>
                {#if onRetry}
                  <button type="button" class="btn btn-sm" onclick={onRetry}>{retryLabel}</button>
                {/if}
              </div>
            {/if}
          </td>
        </tr>
      {:else if placeholders > 0}
        {#each { length: placeholders }, slot (slot)}
          <tr class="plinth-placeholder" aria-hidden="true">
            {#each shown as column (column.key)}
              <td data-align={alignOf(column)} class="plinth-cell">
                <Skeleton class="plinth-placeholder-bar" />
              </td>
            {/each}
            {#if sized}
              <td class="plinth-filler"></td>
            {/if}
          </tr>
        {/each}
      {:else if visible.length === 0}
        <tr>
          <td class="plinth-empty" colspan={span}>
            {#if empty}{@render empty()}{:else}No data{/if}
          </td>
        </tr>
      {:else}
        {#each visible as row, position (rowKey(row))}
          {@const index = offset + position}
          <!-- A row is not an interactive element, and dressing it as one would cost the grid
               semantics that make the table navigable in the first place. When a click handler is
               given the row takes focus and answers Enter and Space, which is the reachable part
               of a button; the app is expected to keep a real control in a cell for anything the
               row click is the only way to do. -->
          <!-- eslint-disable-next-line svelte/a11y-no-noninteractive-element-interactions -->
          <tr
            class:plinth-clickable={onRowClick !== undefined}
            tabindex={onRowClick ? 0 : undefined}
            onclick={onRowClick ? () => activate(row) : undefined}
            onkeydown={onRowClick ? (event) => onRowKey(event, row) : undefined}
          >
            {#if card && form !== "table"}
              <td class="plinth-card" colspan={span}>{@render card(row, index)}</td>
            {/if}
            {#if !card || form !== "card"}
              {#each shown as column (column.key)}
                {@const width = columnWidth(column, columnState)}
                <td
                  data-label={column.label}
                  data-align={alignOf(column)}
                  class={[
                    "plinth-cell",
                    column.numeric && "tabular-nums",
                    sized && width === undefined && "plinth-loose",
                    column.class,
                  ]}
                >
                  {#if width !== undefined}
                    <div
                      class="plinth-fit"
                      class:plinth-floor={!isColumnResizable(column)}
                      style:--plinth-column-width="{width}px"
                    >
                      {@render cellBody(column, row, index)}
                    </div>
                  {:else}
                    {@render cellBody(column, row, index)}
                  {/if}
                </td>
              {/each}
              {#if sized}
                <td class="plinth-filler" aria-hidden="true"></td>
              {/if}
            {/if}
          </tr>
        {/each}
      {/if}
    </tbody>
  </table>
</div>

{#if pageSize !== undefined && sorted.length > 0 && !failed}
  <Paginator
    class="plinth-table-paginator"
    pageNumber={currentPage}
    {pageSize}
    {pageSizes}
    {totalPages}
    totalItems={sorted.length}
    onPageChange={(next) => (page = next)}
    {onPageSizeChange}
    labels={paginatorLabels}
  />
{/if}

<style>
  .plinth-table-wrap {
    position: relative;
    /* The whole breakpoint. Querying the container rather than the viewport is also what lets the
       table be dropped into a narrow box and render its card form on a desktop, which is how the
       showcase demonstrates both at once and how a test reaches either. */
    container: plinth-table / inline-size;
    /* A table that does not fit scrolls inside its own box rather than widening the document. */
    overflow-x: auto;
  }

  .plinth-table-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
    margin-bottom: 0.5rem;
  }

  .plinth-table-toolbar {
    min-width: 0;
  }

  /* The menu keeps the far end of the bar even when there is no toolbar to push it there. */
  .plinth-table-columns {
    margin-left: auto;
  }

  :global(.plinth-table-filters) {
    flex: 1 1 16rem;
  }

  :global(.plinth-table-paginator) {
    margin-top: 0.75rem;
    color: color-mix(in oklch, var(--color-base-content) 70%, transparent);
    font-size: 0.8125rem;
  }

  /* A table with widths still fills its box, and whatever the columns leave over goes to an empty
     column at the end: left to the browser, the spare width would be shared out between the
     columns — the dragged one included — and a drag would never land where the pointer let go. A
     cell that asks for the whole table is given what the others do not need and nothing more, so
     the filler is as wide as the gap and gone once the columns outgrow the box. */
  .plinth-filler {
    width: 100%;
    /* Not negotiable: padding an app puts on every cell would give the gap a width of its own. */
    padding: 0 !important;
  }

  /* The filler squeezes every other column down to the narrowest it can be, which for a column
     with no width has to mean its content on one line, not its longest word. */
  .plinth-loose {
    white-space: nowrap;
  }

  .plinth-head {
    position: relative;
  }

  /* What the box holds wraps or not as the cell around it says, the way it did before the column
     had a width: a header that stood on two lines is pinned on two lines, and only what cannot
     wrap is cut off. */
  .plinth-fit {
    width: var(--plinth-column-width);
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .plinth-floor {
    width: auto;
    min-width: var(--plinth-column-width);
    overflow: visible;
  }

  .plinth-resize {
    position: absolute;
    top: 0;
    right: 0;
    bottom: 0;
    width: 0.625rem;
    cursor: col-resize;
    /* Without it a touch drag on the handle scrolls the table instead of resizing the column. */
    touch-action: none;
  }

  .plinth-resize::after {
    position: absolute;
    top: 25%;
    right: 0.25rem;
    bottom: 25%;
    width: 2px;
    border-radius: 1px;
    background: color-mix(in oklch, var(--color-base-content) 25%, transparent);
    content: "";
    opacity: 0;
    transition: opacity 0.12s ease;
  }

  /* The handle only shows where it is useful — under the pointer, under the keyboard, or in the
     middle of a drag that has left its header behind. */
  .plinth-head:hover .plinth-resize::after,
  .plinth-resize:focus-visible::after,
  .plinth-resizing::after {
    opacity: 1;
  }

  .plinth-resizing::after {
    background: var(--color-primary);
  }

  .plinth-resize:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: -2px;
  }

  [data-align="right"] {
    text-align: right;
  }

  [data-align="center"] {
    text-align: center;
  }

  .plinth-sort {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    color: inherit;
    font: inherit;
    text-align: inherit;
    cursor: pointer;
  }

  .plinth-head[data-align="right"] .plinth-sort {
    /* The button is inline, so aligning the header's text moves the whole button, not its label:
       the arrow has to be pushed to the far edge from inside it. */
    flex-direction: row-reverse;
  }

  .plinth-sort:hover {
    color: var(--color-base-content);
  }

  /* Reserved whether or not this column is the sorted one, so adopting a sort does not shift every
     other header sideways. */
  .plinth-arrow {
    display: inline-block;
    width: 0.75em;
  }

  .plinth-clickable {
    cursor: pointer;
  }

  .plinth-table-progress {
    position: absolute;
    inset: 0 0 auto;
    z-index: 1;
    height: 2px;
    overflow: hidden;
    background: color-mix(in oklch, var(--color-primary) 15%, transparent);
  }

  .plinth-table-progress::after {
    content: "";
    position: absolute;
    inset: 0 auto 0 0;
    width: 35%;
    background: var(--color-primary);
    animation: plinth-table-progress 1.1s ease-in-out infinite;
  }

  @keyframes plinth-table-progress {
    from {
      transform: translateX(-100%);
    }
    to {
      transform: translateX(300%);
    }
  }

  .plinth-refreshing tbody {
    opacity: 0.55;
    transition: opacity 150ms;
  }

  :global(.plinth-placeholder-bar) {
    display: inline-block;
    width: 70%;
    height: 0.85rem;
  }

  .plinth-placeholder td[data-align="right"] :global(.plinth-placeholder-bar) {
    width: 45%;
  }

  .plinth-failed {
    padding: 2rem 1rem;
  }

  .plinth-failed-body {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.75rem;
    color: color-mix(in oklch, var(--color-base-content) 70%, transparent);
    text-align: center;
  }

  .plinth-empty {
    padding: 2rem 1rem;
    color: color-mix(in oklch, var(--color-base-content) 60%, transparent);
    text-align: center;
  }

  .plinth-form-probe {
    --plinth-table-form: table;
  }

  .plinth-card {
    display: none;
  }

  .plinth-sort-menu {
    display: none;
  }

  @container plinth-table (max-width: 40rem) {
    .plinth-form-probe {
      --plinth-table-form: card;
    }

    /* Widths are a table-form arrangement. A card has no columns to size, so the dragged widths
       step aside here and come back when the box widens again. */
    .plinth-loose {
      white-space: normal;
    }

    .plinth-fit {
      width: auto;
      min-width: 0;
      overflow: visible;
    }

    .plinth-resize,
    .plinth-filler {
      display: none;
    }

    /* The cells are restyled by class further down, not here: an element selector carries the
       component's scoping class too, which would outrank `.plinth-cell` and pin every cell to
       `block`. */
    .plinth-table,
    .plinth-table thead,
    .plinth-table tbody,
    .plinth-table tr {
      display: block;
    }

    /* Both daisyUI and the plinth theme rule `.table` header and body cells with a
       `border-bottom` — a rule between the rows of a grid. There is no grid here, so it lands as
       a hairline under each sort pill and a line through the middle of every card. The card's
       outline is the row's own border, so the cell borders go. */
    .plinth-head,
    .plinth-cell,
    .plinth-card {
      border-bottom: 0;
    }

    /* The headers are the only way to re-sort once the columns are gone, so they stay — as a strip
       of pills above the cards rather than as a header row. */
    .plinth-table thead tr {
      display: flex;
      flex-wrap: wrap;
      gap: 0.375rem;
      padding-bottom: 0.75rem;
    }

    .plinth-head {
      display: none;
    }

    .plinth-head.plinth-sortable {
      display: block;
      padding: 0;
      background: none;
    }

    .plinth-sort {
      /* 44px: on a phone these pills are the only sort control there is. */
      min-height: 2.75rem;
      padding: 0 0.875rem;
      border: 1px solid color-mix(in oklch, var(--color-base-content) 15%, transparent);
      /* The theme's own field radius, not a pill: a sort control is a control, and it should
         match the buttons and inputs it sits among rather than inventing a second shape. */
      border-radius: var(--radius-field, 0.5rem);
    }

    .plinth-head[aria-sort]:not([aria-sort="none"]) .plinth-sort {
      border-color: var(--color-primary);
      color: var(--color-primary);
    }

    /* With a sort menu the pills have nothing left to do; the menu above the cards replaces them. */
    .plinth-menu-sorted thead {
      display: none;
    }

    .plinth-sort-menu {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      padding-bottom: 0.75rem;
    }

    .plinth-sort-menu-label {
      flex: none;
      color: color-mix(in oklch, var(--color-base-content) 70%, transparent);
      font-size: 0.875rem;
    }

    .plinth-sort-menu :global(.plinth-sort-select) {
      flex: 1 1 auto;
      min-width: 0;
    }

    /* Square, and as tall as the select beside it: 44px, the touch target the pills had. */
    .plinth-sort-direction {
      flex: none;
      width: 2.75rem;
      height: 2.75rem;
    }

    .plinth-table tbody tr {
      margin-bottom: 0.5rem;
      padding: 0.25rem 0.875rem;
      border: 1px solid color-mix(in oklch, var(--color-base-content) 12%, transparent);
      border-radius: var(--radius-box, 1rem);
      background-color: var(--color-base-100);
    }

    .plinth-cell {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 1rem;
      text-align: end;
    }

    /* The column label travels with the value, because the header it used to sit under is gone.
       `display: block` costs the table its grid semantics here, which is the trade this pairing
       pays for: every cell still names itself, in the reading order. */
    .plinth-cell::before {
      content: attr(data-label);
      color: color-mix(in oklch, var(--color-base-content) 60%, transparent);
      text-align: start;
      white-space: nowrap;
    }

    .has-card .plinth-cell {
      display: none;
    }

    .plinth-card {
      display: block;
      padding: 0.5rem 0;
    }

    .plinth-empty {
      display: block;
      border: 0;
    }
  }
</style>
