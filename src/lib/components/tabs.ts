/** One tab of a `Tabs` row. `id` is the value the row reports. */
export interface TabItem<Id extends string = string> {
  id: Id;
  label: string;
  /**
   * The address of this tab's section, for a page that keeps its tab in the URL. The tab becomes
   * a link, so Ctrl/Cmd-click and middle-click open the section in a new browser tab; a plain
   * click still only selects, and the caller's `onchange` does the navigating. Resolved by the
   * caller: pass it through `resolve()` from an app with a base path.
   */
  href?: string;
}
