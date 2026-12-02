// Process-local admission control for the private profile service.
// One replica until a shared limiter has been implemented and tested.
const WINDOW_MS = 60_000;
const ROUTE_LIMIT = 120;
const SUBJECT_LIMIT = 6;
const ACTIVE_LIMIT = 8;

export class ProfileRateLimit extends Error {
  constructor(readonly retryAfter: number) {
    super("Profile request rate limited");
  }
}

export function createProfileLimits(now = () => performance.now()) {
  let end = now() + WINDOW_MS;
  let requests = 0;
  let active = 0;
  const subjects = new Map<string, number>();
  const inFlight = new Map<string, Promise<string>>();
  const refresh = () => {
    if (now() < end) return;
    end = now() + WINDOW_MS;
    requests = 0;
    subjects.clear();
  };
  const retryAfter = () => Math.max(1, Math.ceil((end - now()) / 1000));

  return {
    // Charge every well-formed request before contacting native auth.
    enter() {
      refresh();
      if (active >= ACTIVE_LIMIT) throw new ProfileRateLimit(1);
      if (requests >= ROUTE_LIMIT) throw new ProfileRateLimit(retryAfter());
      requests++;
      active++;
      return () => {
        active--;
      };
    },
    // Only a freshly verified native subject can consume a customer quota.
    async forSubject(subject: string, operation: () => Promise<string>) {
      refresh();
      // Every caller has independently passed native verification and route
      // admission. Share only this subject's pending result, never a cached ID.
      const pending = inFlight.get(subject);
      if (pending) return pending;
      const count = subjects.get(subject) ?? 0;
      if (count >= SUBJECT_LIMIT) throw new ProfileRateLimit(retryAfter());
      subjects.set(subject, count + 1);
      const result = Promise.resolve().then(operation);
      inFlight.set(subject, result);
      try {
        return await result;
      } finally {
        inFlight.delete(subject);
      }
    },
  };
}
