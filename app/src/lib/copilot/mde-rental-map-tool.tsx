import { useRenderTool } from "@copilotkit/react-core/v2";
import { useMemo } from "react";
import { z } from "zod";
import { InlineApproval } from "@/components/approvals/inline-approval";
import { ToolLine } from "@/components/channels/tool-line";
import { DiscoveryMap } from "@/components/maps/discovery-map";
import { rentalMapResults } from "@/lib/mde/rental-map-results";
import { toolResultFailed } from "@/lib/plugins/tool-result";

function RentalSearchMap({
  answer,
  complete,
}: {
  answer: unknown;
  complete: boolean;
}) {
  const results = useMemo(() => rentalMapResults(answer), [answer]);
  if (results === undefined) {
    return (
      <div className="space-y-1">
        <ToolLine
          label="Search MDE rentals"
          running={!complete}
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
  if (results.length === 0)
    return (
      <p className="text-sm text-muted-foreground">
        No rentals matched this search.
      </p>
    );
  return <DiscoveryMap results={results} />;
}

/** Render only the actual server-owned rental search tool; no model-authored pin arguments. */
export function MdeRentalMapTool() {
  useRenderTool({
    name: "searchRentals",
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
