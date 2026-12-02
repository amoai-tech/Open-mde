/** Synthetic, source-shaped MDE discovery results for native renderer tests. */
type Component = Record<string, unknown> & { id: string; component: string };

export const MDE_DISCOVERY_COMPONENTS: Component[] = [
  {
    id: "root",
    component: "Column",
    children: ["listing", "comparison", "days"],
  },
  {
    id: "listing",
    component: "EntityCard",
    title: "QA apartment A",
    subtitle: "Laureles",
    meta: "COP 3,200,000/month",
  },
  {
    id: "comparison",
    component: "Table",
    caption: "QA rental comparison",
    columns: ["Property", "Monthly rent", "Balcony"],
    rows: [
      ["QA apartment A", "COP 3,200,000", "Unknown"],
      ["QA apartment B", "COP 3,800,000", "Yes"],
    ],
  },
  {
    id: "days",
    component: "Tabs",
    selectedIndex: { "@path": "/day" },
    tabs: [
      { title: "Day 1", child: "day-one" },
      { title: "Day 2", child: "day-two" },
    ],
  },
  {
    id: "day-one",
    component: "List",
    items: ["Plaza Botero"],
  },
  {
    id: "day-two",
    component: "List",
    items: ["Guatapé"],
  },
];
