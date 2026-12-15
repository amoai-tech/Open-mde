-- The rental reader executes search_rentals as itself (SECURITY INVOKER), and the function projects
-- a.updated_at. Grant exactly that column, so the reader can version a record without gaining access
-- to landlord_id, source_key, created_by or anything else it does not already read.
--
-- Ordered before 20261202144500_search_rentals_updated_at_and_unknown_neighborhood.sql so a fresh
-- replay has the privilege in place before the function needs it. On the hosted project both were
-- applied, in the other order, and verified afterwards.

grant select (updated_at) on public.apartments to mde_rental_reader;
