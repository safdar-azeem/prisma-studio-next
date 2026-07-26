import { describe, expect, it } from "vitest";

import {
  flattenStudioTableGroups,
  groupStudioTables,
  tokenizeStudioTableName,
} from "./studio-table-grouping";

function group(tables: string[]) {
  return groupStudioTables({ items: tables, getName: (table) => table });
}

function asRecord(tables: string[]) {
  return Object.fromEntries(
    group(tables).map((entry) => [entry.label, entry.items]),
  );
}

describe("tokenizeStudioTableName", () => {
  it("splits PascalCase and camelCase names", () => {
    expect(tokenizeStudioTableName("AccountingJournalEntry")).toEqual([
      "Accounting",
      "Journal",
      "Entry",
    ]);
    expect(tokenizeStudioTableName("crmCall")).toEqual(["crm", "Call"]);
  });

  it("keeps runs of capitals together", () => {
    // `CRMContact` must yield `CRM`, not three single-letter tokens.
    expect(tokenizeStudioTableName("CRMContact")).toEqual(["CRM", "Contact"]);
  });

  it("handles snake_case, kebab-case and Prisma's leading underscore", () => {
    expect(tokenizeStudioTableName("_prisma_migrations")).toEqual([
      "prisma",
      "migrations",
    ]);
    expect(tokenizeStudioTableName("_ProductToCategory")).toEqual([
      "Product",
      "To",
      "Category",
    ]);
    expect(tokenizeStudioTableName("audit-log-entry")).toEqual([
      "audit",
      "log",
      "entry",
    ]);
  });

  it("splits digits from following words", () => {
    expect(tokenizeStudioTableName("Erp2Migration")).toEqual([
      "Erp2",
      "Migration",
    ]);
  });

  it("returns nothing for a name with no usable characters", () => {
    expect(tokenizeStudioTableName("___")).toEqual([]);
  });
});

describe("groupStudioTables", () => {
  it("groups tables by their shared leading prefix", () => {
    expect(
      asRecord([
        "AccountingConfig",
        "AccountingVoucher",
        "AccountingJournalEntry",
      ]),
    ).toEqual({
      Accounting: [
        "AccountingConfig",
        "AccountingVoucher",
        "AccountingJournalEntry",
      ],
    });
  });

  it("labels groups with the casing the schema actually uses", () => {
    // No built-in vocabulary decides that "Hrm" means "HRM". Whatever the
    // project wrote is what gets shown, so the same feature behaves sensibly
    // for schemas that never heard of these prefixes.
    expect(Object.keys(asRecord(["HrmEmployee", "HrmPayroll"]))).toEqual([
      "Hrm",
    ]);
    expect(Object.keys(asRecord(["HRMEmployee", "HRMPayroll"]))).toEqual([
      "HRM",
    ]);
    expect(Object.keys(asRecord(["WmsBin", "WmsPick"]))).toEqual(["Wms"]);
    expect(Object.keys(asRecord(["ZorbleThing", "ZorbleOther"]))).toEqual([
      "Zorble",
    ]);
  });

  it("capitalises a wholly lower-case prefix for display only", () => {
    expect(Object.keys(asRecord(["crm_call", "crm_contact"]))).toEqual(["Crm"]);
  });

  it("puts tables with no shared prefix in Other rather than hiding them", () => {
    const tables = [
      "AccountingConfig",
      "AccountingVoucher",
      "ActivityLog",
      "Appointment",
      "Conversation",
    ];
    const grouped = asRecord(tables);

    expect(grouped.Other).toEqual([
      "ActivityLog",
      "Appointment",
      "Conversation",
    ]);

    // Nothing may be dropped: every input appears exactly once.
    const emitted = group(tables).flatMap((entry) => entry.items);
    expect(emitted.slice().sort()).toEqual(tables.slice().sort());
  });

  it("orders groups alphabetically and pins Other last", () => {
    const labels = group([
      "ZoneA",
      "ZoneB",
      "AccountingA",
      "AccountingB",
      "Standalone",
    ]).map((entry) => entry.label);

    expect(labels).toEqual(["Accounting", "Zone", "Other"]);
  });

  it("returns nothing when no prefix repeats, so the caller stays flat", () => {
    // One "Other" group wrapping everything is a flat list with extra
    // furniture, so grouping declines rather than pretending to help.
    expect(group(["Alpha", "Beta", "Gamma"])).toEqual([]);
  });

  it("needs at least two tables to form a group", () => {
    const grouped = asRecord(["CrmCall", "CrmContact", "Solo"]);

    expect(grouped.Crm).toHaveLength(2);
    expect(grouped.Other).toEqual(["Solo"]);
  });

  it("groups a table that exactly matches its own prefix with its siblings", () => {
    expect(asRecord(["Product", "ProductVariant", "ProductPrice"])).toEqual({
      Product: ["Product", "ProductVariant", "ProductPrice"],
    });
  });

  it("matches prefixes case-insensitively across naming styles", () => {
    const grouped = group(["crm_call", "CrmContact", "CRMCustomer"]);

    expect(grouped).toHaveLength(1);
    expect(grouped[0].items).toHaveLength(3);
  });

  it("preserves input order inside a group", () => {
    // The caller sorts; grouping must not reshuffle.
    expect(asRecord(["CrmZebra", "CrmApple"]).Crm).toEqual([
      "CrmZebra",
      "CrmApple",
    ]);
  });

  it("sorts the Other group, which is assembled from several prefixes", () => {
    expect(asRecord(["CrmA", "CrmB", "Zulu", "Alpha", "Mike"]).Other).toEqual([
      "Alpha",
      "Mike",
      "Zulu",
    ]);
  });

  it("returns no groups for an empty schema", () => {
    expect(group([])).toEqual([]);
  });

  it("keeps names that tokenize to nothing visible in Other", () => {
    expect(asRecord(["___", "CrmA", "CrmB"]).Other).toEqual(["___"]);
  });

  it("works on a schema using an entirely unfamiliar convention", () => {
    // snake_case, lower-case, no recognisable domain words anywhere.
    const grouped = asRecord([
      "tbl_widget_core",
      "tbl_widget_meta",
      "zz_audit_trail",
      "zz_audit_detail",
      "loose_end",
    ]);

    expect(Object.keys(grouped)).toEqual(["Tbl", "Zz", "Other"]);
    expect(grouped.Other).toEqual(["loose_end"]);
  });

  it("groups the ppg-dev demo public tables by observed prefixes only", () => {
    // These names match demo/ppg-dev/seed-database.ts. They are fixtures for
    // the algorithm, not a built-in vocabulary inside Studio.
    expect(
      asRecord([
        "all_data_types",
        "billing_accounts",
        "billing_invoices",
        "billing_payments",
        "feature_flags",
        "incidents",
        "inventory_items",
        "inventory_movements",
        "inventory_warehouses",
        "organizations",
        "support_agents",
        "support_comments",
        "support_tickets",
        "team_members",
      ]),
    ).toEqual({
      Billing: [
        "billing_accounts",
        "billing_invoices",
        "billing_payments",
      ],
      Inventory: [
        "inventory_items",
        "inventory_movements",
        "inventory_warehouses",
      ],
      Support: ["support_agents", "support_comments", "support_tickets"],
      Other: [
        "all_data_types",
        "feature_flags",
        "incidents",
        "organizations",
        "team_members",
      ],
    });
  });

  it("groups the ppg-dev demo test_app shipping tables while leaving shop tables in Other", () => {
    expect(
      asRecord([
        "customers",
        "order_items",
        "orders",
        "products",
        "shipping_carriers",
        "shipping_packages",
        "shipping_shipments",
      ]),
    ).toEqual({
      Shipping: [
        "shipping_carriers",
        "shipping_packages",
        "shipping_shipments",
      ],
      Other: ["customers", "order_items", "orders", "products"],
    });
  });
});

describe("flattenStudioTableGroups", () => {
  const groups = group([
    "CrmCall",
    "CrmContact",
    "HrmEmployee",
    "HrmPayroll",
  ]);

  it("emits only expanded groups, numbering visible rows consecutively", () => {
    const flattened = flattenStudioTableGroups({
      groups,
      isExpanded: (id) => id === "group:hrm",
    });

    expect(flattened.map((entry) => entry.item)).toEqual([
      "HrmEmployee",
      "HrmPayroll",
    ]);
    // Indices must be contiguous from zero so keyboard highlighting lines up
    // with what is actually rendered.
    expect(flattened.map((entry) => entry.visibleIndex)).toEqual([0, 1]);
  });

  it("emits nothing when every group is collapsed", () => {
    expect(
      flattenStudioTableGroups({ groups, isExpanded: () => false }),
    ).toEqual([]);
  });

  it("keeps group order when everything is expanded", () => {
    const flattened = flattenStudioTableGroups({
      groups,
      isExpanded: () => true,
    });

    expect(flattened.map((entry) => entry.item)).toEqual([
      "CrmCall",
      "CrmContact",
      "HrmEmployee",
      "HrmPayroll",
    ]);
  });
});
