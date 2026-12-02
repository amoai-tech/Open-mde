/** Customer entry points for the MDE tenant, not new routes or tool grants. */
export const MDE_DISCOVERY_PROMPTS = [
  { label: "Rentals", message: "Find furnished apartments in Laureles." },
  {
    label: "Restaurants",
    message: "Recommend restaurants for a romantic dinner in Medellín.",
  },
  {
    label: "Events",
    message: "What events are happening in Medellín this weekend?",
  },
  { label: "Nightlife", message: "Recommend nightlife spots in Medellín." },
  { label: "Explore", message: "What are the best things to do in Medellín?" },
  { label: "Trips", message: "Plan a three-day Medellín trip." },
] as const;

export function mdeDiscoveryPrompts(
  tenantId: string,
  agents: readonly { packageBotId?: string | null }[] | undefined,
) {
  return tenantId === "mde" &&
    agents?.some((agent) => agent.packageBotId === "ask-mde")
    ? MDE_DISCOVERY_PROMPTS
    : undefined;
}
