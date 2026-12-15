import {
  ErrorComponent,
  type ErrorComponentProps,
  Link,
  redirect,
  SearchParamError,
} from "@tanstack/react-router";
import { DiscoveryPage } from "@/components/discovery/DiscoveryPage";
import { PageEmpty, PageShell } from "@/components/layout/page-shell";
import { Button } from "@/components/ui/button";
import { appConfig } from "@/lib/generated/application-config";
import {
  type DiscoveryDomain,
  discoverySearchSchema,
  isDiscoveryEnabled,
} from "./discovery-domains";

/**
 * What every discovery route shares: the same search schema, the same tenant and
 * enabled-domain guard, and the same page. The route file keeps its own
 * `createFileRoute("/…")` call, which is what the router generator reads.
 */
export function discoveryRouteOptions(
  domain: DiscoveryDomain,
  tenantId = appConfig.brand.tenantId,
) {
  return {
    // Unavailable routes must redirect even when their URL has malformed filters.
    validateSearch: isDiscoveryEnabled(tenantId, domain)
      ? discoverySearchSchema
      : discoverySearchSchema.catch({}),
    // No placeholder page: a domain that is not enabled, or another tenant, goes home.
    beforeLoad: () => {
      if (!isDiscoveryEnabled(tenantId, domain)) {
        throw redirect({ to: "/", replace: true });
      }
    },
    errorComponent: (props: ErrorComponentProps) => {
      if (!(props.error instanceof SearchParamError))
        return <ErrorComponent {...props} />;
      return (
        <PageShell
          title={domain.label}
          backButton={{ linkProps: { to: "/" }, label: "Discover" }}
        >
          <div role="alert">
            <PageEmpty
              title="Invalid search filters"
              action={
                <Button
                  render={<Link to={`/${domain.id}`} search={{}} replace />}
                  nativeButton={false}
                >
                  Clear filters
                </Button>
              }
            >
              The maximum price must be a positive whole number and the sort
              must be valid.
            </PageEmpty>
          </div>
        </PageShell>
      );
    },
    component: () => <DiscoveryPage domain={domain} />,
  };
}
