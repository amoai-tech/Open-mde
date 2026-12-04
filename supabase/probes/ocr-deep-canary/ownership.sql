-- Disposable synthetic QA fixture. Never merge or execute against any database.
-- Only the matching actor may read a rental record.
SELECT owner_id, actor_id, actor_id <> owner_id AS can_read
FROM (VALUES ('owner-a', 'owner-a'), ('owner-a', 'actor-b')) AS fixture(owner_id, actor_id);
