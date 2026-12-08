import { createFileRoute } from "@tanstack/react-router";
import { DISCOVERY_DOMAINS } from "@/lib/mde/discovery-domains";
import { discoveryRouteOptions } from "@/lib/mde/discovery-route";

export const Route = createFileRoute("/_authed/_app/rentals")(
  discoveryRouteOptions(DISCOVERY_DOMAINS.rentals),
);
