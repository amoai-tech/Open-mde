/** Normalize empty Compose provider overrides before Mastra loads its bundled SDK clients. */
for (const name of ["OPENAI_BASE_URL", "ANTHROPIC_BASE_URL"]) {
  const value = process.env[name];
  if (value !== undefined && !value.trim()) delete process.env[name];
}
