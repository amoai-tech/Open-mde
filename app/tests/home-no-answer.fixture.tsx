import { CopilotKitProvider } from "@copilotkit/react-core/v2";
import { QueryClientProvider } from "@tanstack/react-query";
import {
  createBrowserHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { takeFirstMessage } from "@/components/channels/transcript-messages";
import { SidebarShell } from "@/components/layout/sidebar-shell";
import { ThemeProvider } from "@/components/theme-provider";
import { SidebarInset } from "@/components/ui/sidebar";
import { type AgentProfile, agentKeys } from "@/lib/agents/queries";
import { authKeys } from "@/lib/auth/queries";
import { appConfig } from "@/lib/generated/application-config";
import { setCurrentOrganization } from "@/lib/organizations/current";
import { queryClient } from "@/query-client";
import { Route as HomeRoute } from "@/routes/_authed/_app/index";

/**
 * The home screen, for home-no-answer.test.tsx to bundle and load in a browser: the app's own route,
 * its composer and the start sequence behind it. The conversation a message opens is a placeholder
 * that says so: this is about what home says when the start fails. What the server answers comes
 * from the test's routes.
 *
 * Started in `default`, the organization those routes answer for, as every test does.
 */
setCurrentOrganization("default");
queryClient.setQueryData(authKeys.currentUser(), {
  id: "fixture-person",
  email: "fixture@example.invalid",
  role: "member",
  onboarding: null,
});
// Exercise the branded home with the same native route and mocked server.
// Real MDE branding is built into the app; keep the fixture's chosen tenant across a reload
// after the native start route removes the original query string.
const fixtureTenant = "home-fixture:mde";
const mde =
  new URLSearchParams(window.location.search).has("mde") ||
  sessionStorage.getItem(fixtureTenant) === "yes";
if (mde) {
  sessionStorage.setItem(fixtureTenant, "yes");
  appConfig.brand.tenantId = "mde";
}

const bot: AgentProfile = {
  assignedToMe: false,
  keyFromOpenBot: false,
  avatarSeed: "seed",
  builtIn: true,
  canManage: true,
  endpoint: null,
  hasAuth: false,
  hasCallbackToken: false,
  isolated: false,
  isolationActive: false,
  isolationOffReason: null,
  hidden: false,
  pinned: false,
  mine: true,
  name: mde ? "Ask MDE" : "Terra Bot",
  packageBotId: mde ? "ask-mde" : undefined,
  roleDescription: "Answers on OpenBot's model.",
  systemOwned: false,
  title: "Analyst",
  visibility: "public",
  id: "terra-bot",
  runsOnOpenBotModel: true,
};
// Put a different public bot first: neither roster order nor display name is identity.
const other = {
  ...bot,
  id: "other-bot",
  name: "Other Bot",
  packageBotId: undefined,
};
const params = new URLSearchParams(window.location.search);
const missing = params.has("missing");
const duplicate = params.has("duplicate");
queryClient.setQueryData(
  agentKeys.list(false),
  mde
    ? missing
      ? [other]
      : [
          other,
          { ...other, id: "jazz-bot", name: "Jazz" },
          { ...bot, id: "org-ask-mde" },
          ...(duplicate ? [{ ...bot, id: "second-ask-mde" }] : []),
        ]
    : [bot],
);

function StartedConversation() {
  const { channelId } = conversationRoute.useParams();
  const [first] = useState(() => takeFirstMessage(channelId));
  return <p data-testid="started-message">{first?.text}</p>;
}
const conversationRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/channel/$channelId",
  component: StartedConversation,
});

/** The app's frame around the page, as `_app` draws it, without the sidebar's own lists. */
const rootRoute = createRootRoute({
  component: () => (
    <SidebarShell className="h-svh overflow-hidden">
      <SidebarInset className="min-h-0 overflow-hidden">
        <Outlet />
      </SidebarInset>
    </SidebarShell>
  ),
});
const router = createRouter({
  history: createBrowserHistory(),
  routeTree: rootRoute.addChildren([
    createRoute({
      getParentRoute: () => rootRoute,
      path: "/",
      validateSearch: HomeRoute.options.validateSearch,
      component: HomeRoute.options.component,
    }),
    conversationRoute,
    createRoute({
      getParentRoute: () => rootRoute,
      path: "/start/$startId",
      component: () => <p data-app-starting="">Starting</p>,
    }),
  ]),
});

const root = document.getElementById("root");
if (root)
  createRoot(root).render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <CopilotKitProvider runtimeUrl="/api/copilotkit">
          <RouterProvider router={router as never} />
        </CopilotKitProvider>
      </ThemeProvider>
    </QueryClientProvider>,
  );
