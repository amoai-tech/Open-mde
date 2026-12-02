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

export const MDE_DISCOVERY_PROMPTS_ES = [
  {
    id: "rentals",
    label: "Alquileres",
    message: "Busca apartamentos amoblados en Laureles.",
  },
  {
    id: "restaurants",
    label: "Restaurantes",
    message: "Recomiéndame restaurantes para una cena romántica en Medellín.",
  },
  {
    id: "events",
    label: "Eventos",
    message: "¿Qué eventos hay en Medellín este fin de semana?",
  },
  {
    id: "nightlife",
    label: "Vida nocturna",
    message: "Recomiéndame lugares de vida nocturna en Medellín.",
  },
  {
    id: "explore",
    label: "Explorar",
    message: "¿Qué cosas puedo hacer en Medellín?",
  },
  {
    id: "trips",
    label: "Viajes",
    message: "Planea un viaje de tres días en Medellín.",
  },
] as const;

export function mdeDiscoveryLocale(language: string | undefined): "en" | "es" {
  return language?.toLowerCase().split("-")[0] === "es" ? "es" : "en";
}

export const MDE_DISCOVERY_COPY = {
  en: {
    title: "Discover Medellín",
    description: "Find your next apartment, experience or adventure.",
    placeholder: "What would you like to discover?",
    region: "Discovery topics",
    heading: "Choose a topic to add a question to your draft.",
    promptLabel: (label: string) => `Add ${label} prompt`,
  },
  es: {
    title: "Descubre Medellín",
    description: "Encuentra tu próximo apartamento, experiencia o aventura.",
    placeholder: "¿Qué te gustaría descubrir?",
    region: "Temas para descubrir",
    heading: "Elige un tema para añadir una pregunta a tu borrador.",
    promptLabel: (label: string) => `Añadir pregunta de ${label}`,
  },
} as const;

export function mdeDiscoveryPrompts(
  tenantId: string,
  agents: readonly { packageBotId?: string | null }[] | undefined,
  locale: "en" | "es" = "en",
) {
  return tenantId === "mde" &&
    agents?.some((agent) => agent.packageBotId === "ask-mde")
    ? locale === "es"
      ? MDE_DISCOVERY_PROMPTS_ES
      : MDE_DISCOVERY_PROMPTS
    : undefined;
}
