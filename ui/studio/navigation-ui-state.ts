export interface NavigationSearchUiState {
  isOpen: boolean;
  term: string;
}

export type TableSearchUiState = NavigationSearchUiState;

export interface NavigationSectionUiState {
  isExpanded: boolean;
}

export interface TableGridFocusRequestUiState {
  requestId: number;
  tableId: string | null;
}

export const TABLE_SEARCH_UI_STATE_KEY = "navigation:table-search";
export const UTILITIES_SECTION_UI_STATE_KEY = "navigation:utilities-section";
export const STREAMS_SECTION_UI_STATE_KEY = "navigation:streams-section";
export const TABLE_GRID_FOCUS_REQUEST_UI_STATE_KEY =
  "navigation:table-grid-focus-request";
