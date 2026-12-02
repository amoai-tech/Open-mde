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

type PackageBot = {
  packageBotId?: string | null;
  hidden?: boolean;
  withheld?: boolean;
};

function askMdeCandidates<T extends PackageBot>(
  tenantId: string,
  agents: readonly T[] | undefined,
): T[] {
  if (tenantId !== "mde") return [];
  return (agents ?? []).filter(
    (agent) =>
      agent.packageBotId === "ask-mde" && !agent.hidden && !agent.withheld,
  );
}

/** Resolve the caller's actual package bot, including organization-specific copies.
 * A missing or ambiguous package identity must not silently pick a different Bot.
 */
export function mdeAskBot<T extends PackageBot>(
  tenantId: string,
  agents: readonly T[] | undefined,
): T | undefined {
  const matches = askMdeCandidates(tenantId, agents);
  return matches.length === 1 ? matches[0] : undefined;
}

export function mdeDiscoveryPrompts(
  tenantId: string,
  agents: readonly PackageBot[] | undefined,
) {
  return askMdeCandidates(tenantId, agents).length > 0
    ? MDE_DISCOVERY_PROMPTS
    : undefined;
}

/** Restored or pasted plain-text Bot addresses retain native routing. Social handles do not. */
function namesBot(
  text: string,
  agents: readonly { name: string }[] | undefined,
): boolean {
  const addresses = text
    .toLowerCase()
    .split(/(?:^|\s)@/)
    .slice(1);
  return addresses.some((address) =>
    agents?.some((agent) => {
      const name = agent.name.toLowerCase();
      return (
        name.length > 0 &&
        address.startsWith(name) &&
        /^(?:$|\s|[,!?;:.](?:\s|$))/.test(address.slice(name.length))
      );
    }),
  );
}

export function usesMdeHomeDefault(
  draft: {
    agentId: string | null;
    commandIds: readonly string[];
    text: string;
  },
  agents: readonly { name: string }[] | undefined,
) {
  return (
    !draft.agentId &&
    draft.commandIds.length === 0 &&
    !/(?:^|\n)\s*\/\S/.test(draft.text) &&
    !namesBot(draft.text, agents)
  );
}
