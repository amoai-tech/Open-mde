import { appConfig } from "../../app/src/lib/generated/application-config";

// The native generator supplies the application brand. Match the static browser
// title and installable app manifest to that same brand inside the build stage.
const { tenantId, productName } = appConfig.brand;
if (tenantId !== "mde" || productName !== "MDE AI") {
  throw new Error("Build must use the MDE tenant brand");
}
const index = Bun.file("app/index.html");
const html = await index.text();
const titles = html.match(/<title\b[^>]*>[\s\S]*?<\/title\s*>/gi) ?? [];
if (titles.length !== 1 || titles[0] !== "<title>OpenBot</title>") {
  throw new Error(
    "Expected exactly one upstream OpenBot title; review MDE branding",
  );
}
await Bun.write(
  index,
  html.replace("<title>OpenBot</title>", `<title>${productName}</title>`),
);
const file = Bun.file("app/public/manifest.webmanifest");
const manifest = await file.json();
await Bun.write(
  file,
  `${JSON.stringify({ ...manifest, name: productName, short_name: productName }, null, 2)}\n`,
);
