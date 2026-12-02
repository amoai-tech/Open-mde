# Runtime and business authorization

Native Google/Better Auth is the identity authority. Read [business identity notes](../../../../examples/mde/data/README.md) and [Supabase skill](../../supabase/SKILL.md). Do not add Supabase Auth as a second login or copy the legacy standalone auth example.

Managed server middleware checks x-openbot-agent-token on routes other than /health; an unset token fails closed. Preserve this restriction and private Railway networking. Do not expose Studio, native run or capability routes publicly. Service authentication alone does not authorize customer business actions. Verify server-side actor mapping, membership, actual database permissions, and two-user denial with unchanged state. Never print tokens or add client service keys.
