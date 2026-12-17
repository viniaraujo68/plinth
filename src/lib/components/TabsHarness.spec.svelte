<script lang="ts">
  import Tabs from "./Tabs.svelte";

  interface Props {
    onchange?: (id: string) => void;
    center?: boolean;
    width?: string;
    hrefs?: Partial<Record<string, string>>;
  }

  const { onchange, center = false, width = "40rem", hrefs = {} }: Props = $props();

  const TABS = [
    { id: "matchdays", label: "Matchdays" },
    { id: "ranking", label: "Ranking" },
    { id: "players", label: "Players" },
    { id: "stats", label: "Group stats" },
  ];

  const tabs = $derived(TABS.map((tab) => ({ ...tab, href: hrefs[tab.id] })));

  let value = $state("ranking");
</script>

<div style:width>
  <Tabs {tabs} bind:value label="Sections" controls="panel" idPrefix="tab" {center} {onchange} />
  <div id="panel" role="tabpanel" aria-labelledby="tab-{value}">Showing {value}</div>
</div>
