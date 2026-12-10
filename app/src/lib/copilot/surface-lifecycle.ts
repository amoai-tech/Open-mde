import { useGenerativeUIRuntime } from "@copilotkit/react-core/v2/generative-ui/native";
import { appConfig } from "@/lib/generated/application-config";
import { MDE_TENANT_ID } from "@/lib/mde/discovery-domains";

/**
 * A SURFACE THE RUNTIME DREW EXISTS, EVEN WHEN ONE OF ITS PARTS COULD NOT BE SHOWN.
 *
 * A Bot often sends a whole answer in one `createSurface` that carries every component inline. The
 * runtime checks each component's name and props by name and accepts the operation; the browser then
 * checks each prop's type as well, and one component whose props are the wrong type (a figure sent as
 * text, a size the catalog doesn't have) rejected the WHOLE `createSurface`. The browser then marked
 * the surface as never created: nothing was drawn, and the next run told the model the surface was
 * "not created", so the runtime refused every follow-up that updated it ("does not exist; send
 * createSurface first"). One bad part cost the answer and every change to it. Found on the Business
 * Intelligence Bot: a headline card with one wrong prop, and "show that by month instead" went
 * nowhere.
 *
 * So the browser reads such a `createSurface` as what it means: make the surface, then put each of
 * its components on it. A component that doesn't fit is the one part rejected, the rest is drawn, the
 * surface exists, the model is told which part failed and why (`describeSurfaces`), and a follow-up
 * that fixes or changes it lands. A `createSurface` with no inline components, and every other
 * operation, is left exactly as it came except for the narrow MDE replay repair below.
 *
 * AT THE ONE DOOR EVERY SURFACE COMES IN BY. The SDK's root reads a running agent's messages, a
 * chat renderer reads its own activity, the canvas reads the conversation's history; all of them go
 * through `manager.ingest`, so that is where the reading is applied, once per manager. The split is a
 * pure function of the content and keeps it a prefix of itself as operations are appended, so the
 * manager's own bookkeeping (it applies only operations it has not applied yet) is unchanged.
 */

type Json = Record<string, unknown>;

function isRecord(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * One operation, as the operations the browser applies: a `createSurface` with inline components
 * becomes the `createSurface` without them, then one `updateComponents` per component, in order.
 */
function splitOperation(operation: unknown): unknown[] {
  if (!isRecord(operation) || !isRecord(operation.createSurface))
    return [operation];
  const { components, ...create } = operation.createSurface;
  if (!Array.isArray(components) || components.length === 0) return [operation];
  const surfaceId = create.surfaceId;
  return [
    { ...operation, createSurface: create },
    ...components.map((component) => ({
      version: operation.version,
      updateComponents: { surfaceId, components: [component] },
    })),
  ];
}

/** Recover only the observed MDE EntityCard string-array mismatch. */
function repairMdeCard(component: unknown): unknown {
  if (
    !isRecord(component) ||
    component.component !== "EntityCard" ||
    !Array.isArray(component.description) ||
    component.description.length === 0 ||
    !component.description.every((part) => typeof part === "string")
  )
    return component;

  // A recorded MDE search supplied string arrays instead of the catalog's string.
  // Recover the literal facts without changing IDs, prices or links. The malformed
  // historical payload does not establish media provenance, so do not load its image.
  const repaired: Json = {
    ...component,
    description: component.description.join(" · "),
  };
  delete repaired.image;
  return repaired;
}

function repairMdeOperation(operation: unknown): unknown {
  if (!isRecord(operation)) return operation;
  for (const key of ["createSurface", "updateComponents"] as const) {
    const part = operation[key];
    if (!isRecord(part) || !Array.isArray(part.components)) continue;
    const original = part.components;
    const components = original.map(repairMdeCard);
    if (components.some((component, index) => component !== original[index]))
      return { ...operation, [key]: { ...part, components } };
  }
  return operation;
}

/** Repair the observed MDE card mismatch and apply inline surface components separately.
 * Unchanged activity content retains its identity.
 */
export function withPartsAppliedApart<T>(
  content: T,
  tenantId = appConfig.brand.tenantId,
): T {
  if (!isRecord(content) || !Array.isArray(content.operations)) return content;
  const operations = content.operations as unknown[];
  const repaired =
    tenantId === MDE_TENANT_ID
      ? operations.map(repairMdeOperation)
      : operations;
  const split = repaired.flatMap(splitOperation);
  if (
    split.length === operations.length &&
    split.every((operation, index) => operation === operations[index])
  )
    return content;
  return { ...content, operations: split };
}

type Manager = NonNullable<
  ReturnType<typeof useGenerativeUIRuntime>
>["manager"];

/** The managers already reading surfaces this way. */
const reading = new WeakSet<Manager>();

/** Make one manager read every surface with its parts applied apart. Once per manager. */
export function readPartsApart(
  manager: Manager,
  tenantId = appConfig.brand.tenantId,
): void {
  if (reading.has(manager)) return;
  reading.add(manager);
  const ingest = manager.ingest.bind(manager);
  manager.ingest = (threadId, agentId, content) =>
    ingest(threadId, agentId, withPartsAppliedApart(content, tenantId));
}

/**
 * Mounted once, inside the CopilotKit provider and before everything that draws a surface: from the
 * first surface on, a drawn surface with one part that doesn't fit is still a surface. Renders nothing.
 *
 * DURING RENDER, NOT IN AN EFFECT. A renderer ingests its surface in a layout effect, and effects
 * run children first, so an effect here could come after the first surface had been read the old
 * way. Reading the manager this way is idempotent and changes nothing React draws.
 */
export function SurfaceLifecycle(): null {
  const runtime = useGenerativeUIRuntime();
  if (runtime) readPartsApart(runtime.manager);
  return null;
}
