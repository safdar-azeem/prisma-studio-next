import { Table } from "@tanstack/react-table";

import { CheckboxTable } from "@/ui/components/ui/checkbox-table";

export interface SelectHeaderCellProps {
  table: Table<Record<string, unknown>>;
  readonly: boolean;
}

export function SelectHeaderCell(props: SelectHeaderCellProps) {
  const { table, readonly } = props;
  const checked = table.getIsAllRowsSelected()
    ? true
    : table.getIsSomeRowsSelected()
      ? "indeterminate"
      : false;

  return (
    <CheckboxTable
      checked={checked}
      onCheckedChange={(value) => table.toggleAllRowsSelected(!!value)}
      disabled={readonly}
      className="pointer-events-none size-4"
    />
  );
}
