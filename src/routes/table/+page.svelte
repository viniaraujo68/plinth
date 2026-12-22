<script lang="ts">
  import { resolve } from "$app/paths";
  import SegmentedControl from "$lib/components/SegmentedControl.svelte";
  import { createFormatters } from "$lib/formatters.js";
  import { DataTable, type Column, type ColumnState, type SortState } from "$lib/table/index.js";

  interface Peak {
    id: string;
    name: string;
    range: string;
    /** Metres above sea level. */
    height: number;
    /** `null` for a summit nobody has stood on, which is what makes the nulls-last rule visible. */
    firstAscent: Date | null;
    grade: "walk-up" | "technical" | "extreme";
  }

  const peak = (
    id: string,
    name: string,
    range: string,
    height: number,
    firstAscent: string | null,
    grade: Peak["grade"],
  ): Peak => ({
    id,
    name,
    range,
    height,
    firstAscent: firstAscent === null ? null : new Date(firstAscent),
    grade,
  });

  const PEAKS: Peak[] = [
    peak("everest", "Everest", "Mahalangur Himal", 8849, "1953-05-29", "extreme"),
    peak("k2", "K2", "Baltoro Karakoram", 8611, "1954-07-31", "extreme"),
    peak("denali", "Denali", "Alaska Range", 6190, "1913-06-07", "technical"),
    peak("kilimanjaro", "Kilimanjaro", "Eastern Rift", 5895, "1889-10-06", "walk-up"),
    peak("matterhorn", "Matterhorn", "Pennine Alps", 4478, "1865-07-14", "technical"),
    peak("fuji", "Fuji", "Fuji Volcanic", 3776, null, "walk-up"),
    peak("olympus", "Olympus", "Olympus Massif", 2917, "1913-08-02", "walk-up"),
  ];

  // Pinned to one locale rather than the visitor's, so the prerendered HTML and the hydrated page
  // agree on every string in the table.
  const format = createFormatters("en-US", { date: { dateStyle: "medium" } });

  /** Ordering a badge needs a rank; the label alone would sort alphabetically, which means nothing. */
  const RANK: Record<Peak["grade"], number> = { "walk-up": 0, technical: 1, extreme: 2 };
  const GRADE_CLASS: Record<Peak["grade"], string> = {
    "walk-up": "badge-success",
    technical: "badge-warning",
    extreme: "badge-error",
  };

  const columns: Column<Peak>[] = $derived([
    { key: "rank", label: "#", sortable: false, align: "center", cell: rank },
    { key: "name", label: "Peak" },
    { key: "range", label: "Range" },
    { key: "height", label: "Elevation", numeric: true, cell: elevation, sortBy: (r) => r.height },
    { key: "firstAscent", label: "First ascent", cell: ascent, sortBy: (r) => r.firstAscent },
    { key: "grade", label: "Grade", align: "center", cell: grade, sortBy: (r) => RANK[r.grade] },
  ]);

  const FEET_PER_METRE = 3.28084;

  let unit = $state<"m" | "ft">("m");
  let arranged = $state<ColumnState | undefined>();

  const arrangedColumns: Column<Peak>[] = $derived([
    { key: "rank", label: "#", sortable: false, align: "center", cell: rank, hideable: false },
    { key: "name", label: "Peak", hideable: false, minWidth: 80 },
    { key: "range", label: "Range" },
    {
      key: "height",
      label: unit === "m" ? "Elevation (m)" : "Elevation (ft)",
      numeric: true,
      cell: elevationIn,
      sortBy: (r) => r.height,
    },
    {
      key: "firstAscent",
      label: "First ascent",
      cell: ascent,
      sortBy: (r) => r.firstAscent,
      hiddenByDefault: true,
    },
    { key: "grade", label: "Grade", align: "center", cell: grade, sortBy: (r) => RANK[r.grade] },
  ]);

  let sort = $state<SortState | undefined>({ key: "height", direction: "desc" });
  let selected = $state<Peak | undefined>();
  let useCardSnippet = $state(false);
  let useSortMenu = $state(false);
</script>

{#snippet rank(_peak: Peak, index: number)}
  <span
    class={["tabular-nums", index === 0 ? "font-semibold text-primary" : "text-base-content/50"]}
  >
    {index + 1}
  </span>
{/snippet}

{#snippet elevation(peak: Peak)}
  {format.number(peak.height)} m
{/snippet}

{#snippet elevationIn(peak: Peak)}
  {format.number(unit === "m" ? peak.height : Math.round(peak.height * FEET_PER_METRE))}
{/snippet}

{#snippet ascent(peak: Peak)}
  {#if peak.firstAscent}
    {format.date(peak.firstAscent)}
  {:else}
    <span class="text-base-content/50">Unclimbed</span>
  {/if}
{/snippet}

{#snippet grade(peak: Peak)}
  <span class="badge badge-sm {GRADE_CLASS[peak.grade]}">{peak.grade}</span>
{/snippet}

{#snippet peakCard(peak: Peak)}
  <div class="flex items-baseline justify-between gap-3">
    <span class="font-semibold">{peak.name}</span>
    <span class="tabular-nums">{format.number(peak.height)} m</span>
  </div>
  <div class="flex items-baseline justify-between gap-3 text-sm text-base-content/60">
    <span>{peak.range}</span>
    {@render grade(peak)}
  </div>
{/snippet}

<main class="mx-auto flex w-full max-w-5xl flex-col gap-12 p-6 sm:p-10">
  <header class="flex flex-col gap-3">
    <h1 class="text-3xl font-semibold tracking-tight">DataTable</h1>
    <p class="max-w-2xl text-base-content/70">
      Columns described once, as data; rows ordered in the browser. Below a breakpoint the same DOM
      becomes a list of cards — the header row collapses into a strip of sort pills and every cell
      prints its column's label beside its value. Which form renders is a container query on the
      table's own wrapper, so there is no resize listener, no
      <code class="kbd kbd-sm">matchMedia</code>, and nothing that can flash the wrong layout on the
      first paint.
    </p>
    <p class="max-w-2xl text-base-content/70">
      When a table asks for it, the reader can arrange the columns too: show, hide and reorder them
      from a menu, drag a header's edge to resize one, and find the table the way they left it after
      a reload. Columns can declare a filter and the table can page its rows — both on
      <a class="link" href={resolve("/table/filters")}>their own page</a>. It stays short of a data
      grid — no virtualization, no saved views; a table that needs those needs a different
      component.
    </p>
  </header>

  <section class="flex flex-col gap-4">
    <h2 class="text-xs font-medium tracking-[0.06em] text-base-content/50 uppercase">
      Sortable, wide
    </h2>
    <p class="max-w-2xl text-sm text-base-content/70">
      Click a header to sort, click it again to reverse; there is no third, unsorted step to walk
      through. A numeric column opens on its largest value, a text column on its first — "top by
      elevation" is what a number column is almost always there to answer. Fuji has no first ascent
      on record, so it sits at the end of that column in
      <em>both</em> directions: a blank is never the answer to "which was first".
    </p>
    <p class="max-w-2xl text-sm text-base-content/70">
      Elevation, first ascent and grade all render through a per-column cell snippet and sort
      through <code class="kbd kbd-sm">sortBy</code>, which is the split that keeps a formatted date
      ordered by its instant and a badge ordered by its severity rather than by its spelling.
    </p>
    <p class="max-w-2xl text-sm text-base-content/70">
      The leading <code class="kbd kbd-sm">#</code> column is a cell snippet that ignores its row
      entirely: a snippet is rendered with the row and, second, its 0-based position in the order on
      screen, so the rank follows the sort instead of being derived a second time outside the table.
      The
      <code class="kbd kbd-sm">card</code> snippet below gets the same pair — and a snippet declared with
      only the row, like this page's own card, stays valid and just ignores the position.
    </p>
    <p class="max-w-2xl text-sm text-base-content/70">
      Every sort control here is named through
      <code class="kbd kbd-sm">sortLabel</code>, so a screen reader announces "Sort by Elevation"
      rather than the bare column label. It is a function of the column rather than a string,
      because the library ships no translations; left out, the button keeps its own label as its
      name.
    </p>

    <div class="rounded-box border border-base-content/10 bg-base-100 p-2" data-testid="wide">
      <DataTable
        rows={PEAKS}
        {columns}
        rowKey={(peak) => peak.id}
        bind:sort
        class="table-zebra"
        label="Peaks"
        sortLabel={(column) => `Sort by ${column.label}`}
        onRowClick={(peak) => (selected = peak)}
      />
    </div>

    <p class="text-sm text-base-content/60">
      Sorted by <code class="kbd kbd-sm" data-testid="sort-state"
        >{sort ? `${sort.key} ${sort.direction}` : "nothing"}</code
      >
      · last row clicked:
      <code class="kbd kbd-sm" data-testid="selected">{selected?.name ?? "none"}</code>
    </p>
  </section>

  <section class="flex flex-col gap-4">
    <h2 class="text-xs font-medium tracking-[0.06em] text-base-content/50 uppercase">
      Narrow — card form
    </h2>
    <p class="max-w-2xl text-sm text-base-content/70">
      The same component, the same columns, the same bound sort state as above — the only difference
      is the width of the box. Sorting from the pills here moves the rows in the wide table too, and
      the <code class="kbd kbd-sm">#</code> column renumbers itself in both. The pills are the same
      button the wide table's headers use, so <code class="kbd kbd-sm">sortLabel</code> names them without
      a second prop.
    </p>

    <label class="flex w-fit items-center gap-2 text-sm">
      <input
        type="checkbox"
        class="toggle toggle-sm"
        data-testid="card-snippet"
        bind:checked={useCardSnippet}
      />
      Use a <code class="kbd kbd-sm">card</code> snippet instead of label/value pairs
    </label>

    <label class="flex w-fit items-center gap-2 text-sm">
      <input
        type="checkbox"
        class="toggle toggle-sm"
        data-testid="sort-menu"
        bind:checked={useSortMenu}
      />
      Use <code class="kbd kbd-sm">sortMenuLabel</code> — one select and a direction button instead of
      the pills
    </label>

    <div
      class="w-[375px] max-w-full rounded-box border border-base-content/15 p-2"
      data-testid="narrow"
    >
      <DataTable
        rows={PEAKS}
        {columns}
        rowKey={(peak) => peak.id}
        bind:sort
        label="Peaks, narrow"
        sortLabel={(column) => `Sort by ${column.label}`}
        card={useCardSnippet ? peakCard : undefined}
        sortMenuLabel={useSortMenu ? "Sort by" : undefined}
      />
    </div>
  </section>

  <section class="flex flex-col gap-4">
    <h2 class="text-xs font-medium tracking-[0.06em] text-base-content/50 uppercase">
      Arranged by the reader
    </h2>
    <p class="max-w-2xl text-sm text-base-content/70">
      <code class="kbd kbd-sm">columnsLabel</code> adds the menu at the end of the bar above the
      table: a checkbox per column, a drag grip, and a step button each way for the keyboard. The
      rank and the peak are <code class="kbd kbd-sm">hideable: false</code>, so they are listed
      without a checkbox; the first ascent starts hidden through
      <code class="kbd kbd-sm">hiddenByDefault</code>. The other end of the bar is the
      <code class="kbd kbd-sm">toolbar</code> snippet — here a unit switch.
    </p>
    <p class="max-w-2xl text-sm text-base-content/70">
      <code class="kbd kbd-sm">resizable</code> grows a handle on every header's right edge: drag
      it, double-click it to hand the column back to its content, or focus it and use the arrow
      keys, with Shift for bigger steps and Home to reset. Only that column changes: the first
      resize pins the others at the width they have on screen, so the rest of the table slides
      instead of reflowing, and scrolls inside its box once it outgrows it. Everything lands in one
      bound
      <code class="kbd kbd-sm">columnState</code>, and <code class="kbd kbd-sm">storageKey</code> keeps
      it across a reload.
    </p>

    <div class="rounded-box border border-base-content/10 bg-base-100 p-2" data-testid="arranged">
      <DataTable
        rows={PEAKS}
        columns={arrangedColumns}
        rowKey={(peak) => peak.id}
        sort={{ key: "height", direction: "desc" }}
        bind:columnState={arranged}
        storageKey="plinth-showcase:peaks"
        resizable
        columnsLabel="Columns"
        resetColumnsLabel="Reset columns"
        label="Peaks, arranged"
        sortLabel={(column) => `Sort by ${column.label}`}
      >
        {#snippet toolbar()}
          <SegmentedControl
            bind:value={unit}
            size="sm"
            label="Elevation unit"
            caption="Elevation in"
            options={[
              { id: "m", label: "metres" },
              { id: "ft", label: "feet" },
            ]}
          />
        {/snippet}
      </DataTable>
    </div>

    <p class="text-sm text-base-content/60">
      Column state:
      <code class="kbd kbd-sm" data-testid="arranged-state"
        >{arranged ? JSON.stringify(arranged) : "as declared"}</code
      >
    </p>
  </section>

  <section class="flex flex-col gap-4">
    <h2 class="text-xs font-medium tracking-[0.06em] text-base-content/50 uppercase">Empty</h2>
    <p class="max-w-2xl text-sm text-base-content/70">
      The headers stay: a table that emptied out because of a filter still has to let the reader
      change their mind about the order they will see the next rows in.
    </p>
    <div
      class="rounded-box border border-base-content/10 bg-base-100 p-2"
      data-testid="empty-table"
    >
      <DataTable rows={[]} {columns} rowKey={(peak) => peak.id} label="No peaks">
        {#snippet empty()}
          <span data-testid="empty-message">No peaks match this filter.</span>
        {/snippet}
      </DataTable>
    </div>
  </section>
</main>
