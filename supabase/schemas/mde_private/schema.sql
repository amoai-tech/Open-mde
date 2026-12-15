CREATE SCHEMA "mde_private";

GRANT USAGE ON SCHEMA "mde_private" TO "mde_business_login", "mde_business_reader", "mde_business_writer", "mde_profile_runtime", "mde_profile_writer", "mde_rental_reader";

GRANT USAGE ON SCHEMA "mde_private" TO "mde_actor_resolver";

GRANT USAGE ON SCHEMA "mde_private" TO "mde_actor_resolver_owner";
