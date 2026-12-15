import { useRenderTool } from "@copilotkit/react-core/v2";
import { useMemo } from "react";
import { z } from "zod";
import { InlineApproval } from "@/components/approvals/inline-approval";
import { ToolLine } from "@/components/channels/tool-line";
import { DiscoveryMap } from "@/components/maps/discovery-map";
import { rentalMapResults } from "@/lib/mde/rental-map-results";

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
      <ToolLine
        label="Search MDE rentals"
        running={!complete}
        failed={complete}
      >
        {complete ? <p>Map results unavailable for this search.</p> : null}
      </ToolLine>
    );
  }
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
