import { useQuery } from "@tanstack/react-query";
import { WHOLE_ROWS } from "@/components/layout/page-parts";
import { PageShell } from "@/components/layout/page-shell";
import { Button } from "@/components/ui/button";
import { chiefOfStaffQueryOptions } from "@/lib/chief-of-staff/queries";
import { loadFailure } from "@/lib/load-failure";
import { ProactivityOffNotice } from "./off-notice";
import { BACK_TO_SETTINGS } from "./page-frame";
import { AppsSection } from "./sees-more";

/**
 * The apps it reads, on a screen of its own, opened from Settings → What it watches → Your apps: each
 * app the person connected, with a switch, saved as soon as it changes (`AppsSection`).
 */
export function ChiefOfStaffAppsScreen() {
  const state = useQuery(chiefOfStaffQueryOptions());
  const off = state.data?.off ?? null;
  return (
    <PageShell
      className={WHOLE_ROWS}
      backButton={BACK_TO_SETTINGS}
      description="Each app you connected. Switch one off and your Chief of Staff stops reading it."
      title="Your apps"
    >
      <ProactivityOffNotice off={off} />
      {/* Each app's switch: the one screen that changes which apps it reads. */}
      <div className="contents" data-proactivity-setting="chief-of-staff-apps">
        {state.error ? (
          <div className="flex flex-wrap items-center gap-2">
            <p role="alert" className="text-destructive text-sm">
              {loadFailure(
                state.error,
                "Could not load Chief of Staff settings.",
              )}
            </p>
            <Button
              size="sm"
              variant="outline"
              onClick={() => void state.refetch()}
              disabled={state.isFetching}
            >
              Retry
            </Button>
          </div>
        ) : null}
        <AppsSection off={off} settingsUnknown={!state.isSuccess} />
      </div>
    </PageShell>
  );
}
