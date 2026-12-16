import { useRenderTool } from "@copilotkit/react-core/v2";
import { outcomeForPerson } from "@openbot/shared/approval-outcomes";
import { useContext, useMemo } from "react";
import { z } from "zod";
import { InlineApproval } from "@/components/approvals/inline-approval";
import { ToolLine } from "@/components/channels/tool-line";
import { TurnInFlightContext } from "@/components/gallery/streaming";
import { DiscoveryMap } from "@/components/maps/discovery-map";
import { SEARCH_RENTALS_TOOL } from "@/lib/mde/discovery-domains";
import { rentalMapResults } from "@/lib/mde/rental-map-results";
import { asText, refusalOf, toolResultFailed } from "@/lib/plugins/tool-result";

function RentalSearchMap({
  answer,
  complete,
}: {
  answer: unknown;
  complete: boolean;
}) {
  const live = useContext(TurnInFlightContext);
  const page = useMemo(() => rentalMapResults(answer), [answer]);
  const refusal = refusalOf(asText(answer));
  if (refusal !== undefined)
    return (
      <ToolLine
        label="Search MDE rentals"
        refused
        detail={outcomeForPerson(refusal)}
      />
    );
  if (page === undefined) {
    return (
      <div className="space-y-1">
        <ToolLine
          label="Search MDE rentals"
          running={!complete && live}
          interrupted={!complete && !live}
          failed={toolResultFailed(answer)}
        />
        {complete ? (
          <p role="status" className="text-sm text-muted-foreground">
            Map results unavailable for this search.
          </p>
        ) : null}
      </div>
    );
  }
  const { results, returned, truncated, mayHaveMore } = page;
  const partial = truncated || mayHaveMore;
  if (results.length === 0 && !partial)
    return (
      <p className="text-sm text-muted-foreground">
        No rentals matched this search.
      </p>
    );
  return (
    <div className="space-y-2">
      {partial && (
        <p role="status" className="text-sm text-muted-foreground">
          Some matching rentals may not be shown. Narrow your search for more
          complete results.
        </p>
      )}
      {returned > results.length ? (
        <p role="status" className="text-sm text-muted-foreground">
          Showing {results.length} of {returned} returned listings.{" "}
          {returned - results.length} omitted because their records could not be
          validated.
        </p>
      ) : null}
      {results.length > 0 && <DiscoveryMap results={results} />}
    </div>
  );
}

/** Render only the actual server-owned rental search tool; no model-authored pin arguments. */
export function MdeRentalMapTool() {
  useRenderTool({
    name: SEARCH_RENTALS_TOOL,
    // The server owns search arguments and authorization. Accept its actual
    // argument shape for rendering, but derive every pin from its result only.
    parameters: z.object({}).passthrough(),
    render: ({ result, status, toolCallId }) => (
      <InlineApproval
        toolCallId={toolCallId}
        fallback={
          <RentalSearchMap answer={result} complete={status === "complete"} />
        }
      />
    ),
  });
  return null;
}
