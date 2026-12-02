/** Customer entry points for the MDE tenant, not new routes or tool grants. */
export const MDE_DISCOVERY_PROMPTS = [
  {
    id: "rentals",
    label: "Rentals",
    message: "Find furnished apartments in Laureles.",
  },
  {
    id: "restaurants",
    label: "Restaurants",
    message: "Recommend restaurants for a romantic dinner in Medellín.",
  },
  {
    id: "events",
    label: "Events",
    message: "What events are happening in Medellín this weekend?",
  },
  {
    id: "nightlife",
    label: "Nightlife",
    message: "Recommend nightlife spots in Medellín.",
  },
  {
    id: "explore",
    label: "Explore",
    message: "What are the best things to do in Medellín?",
  },
  { id: "trips", label: "Trips", message: "Plan a three-day Medellín trip." },
] as const;

/** Resolve the caller's actual package bot, including organization-specific copies.
 * A missing or ambiguous package identity must not silently pick a different Bot.
 */
export function mdeAskBot<
  T extends {
    packageBotId?: string | null;
    hidden?: boolean;
    withheld?: boolean;
  },
>(tenantId: string, agents: readonly T[] | undefined): T | undefined {
  if (tenantId !== "mde") return undefined;
  const matches = agents?.filter(
    (agent) =>
      agent.packageBotId === "ask-mde" && !agent.hidden && !agent.withheld,
  );
  return matches?.length === 1 ? matches[0] : undefined;
}

export function mdeDiscoveryPrompts(
  tenantId: string,
  agents:
    | readonly {
        packageBotId?: string | null;
        hidden?: boolean;
        withheld?: boolean;
      }[]
    | undefined,
) {
  return mdeAskBot(tenantId, agents) ? MDE_DISCOVERY_PROMPTS : undefined;
}

/** Keep native routing for explicit chips and plain-text addresses restored after a failed start. */
export function usesMdeHomeDefault(draft: {
  agentId: string | null;
  commandIds: readonly string[];
  text: string;
}) {
  return (
    !draft.agentId &&
    draft.commandIds.length === 0 &&
    !/(?:^|\s)@\S|(?:^|\n)\s*\/\S/.test(draft.text)
  );
}
