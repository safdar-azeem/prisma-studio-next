/**
 * Compact viewports may collapse the expandable search control to an icon.
 * Desktop and unknown viewports keep the input persistently visible.
 */
export function shouldCollapseExpandableSearchControl(): boolean {
  if (
    typeof window === "undefined" ||
    typeof window.matchMedia !== "function"
  ) {
    return false;
  }

  return window.matchMedia("(max-width: 767px)").matches;
}
