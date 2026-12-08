import { redirect } from "@tanstack/react-router";
import { DiscoveryPage } from "@/components/discovery/DiscoveryPage";
import { appConfig } from "@/lib/generated/application-config";
import {
  type DiscoveryDomain,
  discoverySearchSchema,
} from "./discovery-domains";

/**
 * What every discovery route shares: the same search schema, the same tenant and
 * enabled-domain guard, and the same page. The route file keeps its own
 * `createFileRoute("/…")` call, which is what the router generator reads.
 */
export function discoveryRouteOptions(domain: DiscoveryDomain) {
  return {
    validateSearch: discoverySearchSchema,
    // No placeholder page: a domain that is not enabled, or another tenant, goes home.
    beforeLoad: () => {
      if (!domain.enabled || appConfig.brand.tenantId !== "mde") {
        throw redirect({ to: "/", replace: true });
      }
    },
    component: () => <DiscoveryPage domain={domain} />,
  };
}
