import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, waitFor } from "@testing-library/react";
import { PageGlimpse } from "@/components/artifacts/viewer/page-glimpse";
import { artifactKeys } from "@/lib/artifacts/queries";
import { setCurrentOrganization } from "@/lib/organizations/current";
import { settleReactWork } from "./settle-react-work";

beforeAll(() => GlobalRegistrator.register());
const originalFetch = globalThis.fetch;
afterEach(() => {
  cleanup();
  globalThis.fetch = originalFetch;
  setCurrentOrganization(undefined);
});
afterAll(async () => {
  await settleReactWork();
  GlobalRegistrator.unregister();
});

test("a refused fresh page address displays the already-read source, not an empty card", async () => {
  setCurrentOrganization("default");
  const artifact = "Pm2Kx7Wd4Rt9Ls1Vq6Nb3J";
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const reads: string[] = [];
  globalThis.fetch = Object.assign(
    async (input: RequestInfo | URL) => {
      const address = input instanceof Request ? input.url : String(input);
      reads.push(address);
      return Response.json(
        { error: "This artifact is no longer accessible." },
        { status: 403 },
      );
    },
    { preconnect: originalFetch.preconnect },
  );
  try {
    const view = render(
      <QueryClientProvider client={client}>
        <PageGlimpse
          artifactId={artifact}
          title="Mortgage calculator"
          version={1}
          contentUrl="https://artifacts.example/expired"
          thumbnail={null}
          files={[
            {
              name: "index.html",
              text: "<h1>Mortgage calculator</h1>",
              language: "html",
            },
          ]}
        />
      </QueryClientProvider>,
    );
    await waitFor(() => {
      expect(
        client.getQueryState(artifactKeys.frame(artifact, 1))?.status,
      ).toBe("error");
      expect(
        view.container.querySelector("[data-slot=artifact-source]")
          ?.textContent,
      ).toContain("Mortgage calculator");
    });
    expect(reads).toHaveLength(1);
    expect(reads[0]).toContain(`/artifacts/${artifact}/versions/1`);
    expect(
      view.container.querySelector("[data-slot=artifact-page-live]"),
    ).toBeNull();
    expect(view.container.querySelector("iframe")).toBeNull();
  } finally {
    cleanup();
    client.clear();
  }
});
