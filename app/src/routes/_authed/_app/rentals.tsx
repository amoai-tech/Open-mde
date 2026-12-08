import { createFileRoute, redirect } from "@tanstack/react-router";
import { DiscoveryPage } from "@/components/discovery/DiscoveryPage";
import { appConfig } from "@/lib/generated/application-config";
import {
  DISCOVERY_DOMAINS,
  discoverySearchSchema,
} from "@/lib/mde/discovery-domains";

const domain = DISCOVERY_DOMAINS.rentals;

export const Route = createFileRoute("/_authed/_app/rentals")({
  validateSearch: discoverySearchSchema,
  // No placeholder page: a domain that is not enabled, or another tenant, goes home.
  beforeLoad: () => {
    if (!domain.enabled || appConfig.brand.tenantId !== "mde") {
      throw redirect({ to: "/", replace: true });
    }
  },
  component: () => <DiscoveryPage domain={domain} />,
});
