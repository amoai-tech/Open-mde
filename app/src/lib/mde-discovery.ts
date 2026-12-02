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

/** A leading, complete visible Bot name is an explicit textual address. Handles in ordinary questions are not. */
function namesBot(
  text: string,
  agents: readonly (PackageBot & { name: string })[] | undefined,
): boolean {
  const address = text.trimStart().toLowerCase();
  if (!address.startsWith("@")) return false;
  return (
    agents?.some((agent) => {
      if (agent.hidden || agent.withheld) return false;
      const name = `@${agent.name.toLowerCase()}`;
      return (
        agent.name.length > 0 &&
        address.startsWith(name) &&
        /^(?:$|\s|:|[,!?;.](?:\s|$))/.test(address.slice(name.length))
      );
    }) ?? false
  );
}

/** Only a granted leading skill slug is a textual skill; file paths and ordinary slash text are not. */
export function mdeTextSkill(
  text: string,
  skills: readonly string[],
): string | undefined {
  const match = /^\s*\/([^\s]+)(?:\s|$)/.exec(text);
  return match?.[1] && skills.includes(match[1]) ? match[1] : undefined;
}

export function usesMdeHomeDefault(
  draft: {
    agentId: string | null;
    commandIds: readonly string[];
    text: string;
  },
  agents: readonly (PackageBot & { name: string })[] | undefined,
  skills: readonly string[] = [],
) {
  return (
    !draft.agentId &&
    draft.commandIds.length === 0 &&
    !mdeTextSkill(draft.text, skills) &&
    !namesBot(draft.text, agents)
  );
}
