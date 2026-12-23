-- match_tags — short notes members leave on a played match.
--
-- A tag is about the whole match (player_id NULL: "袋口緊", the table played tight) or about one
-- player in it ("遲到"). Each member adds a given tag to a given subject once; the app folds the
-- same tag from several members into one chip with a count. Tags never feed ELO.
--
-- match_id deliberately has no foreign key: the club document deletes a match row on 刪除 and puts
-- it back on 復原, and a cascade would silently lose the tags across that undo. Reads join
-- state_matches, so a tag on a match that is really gone is never shown.

CREATE TABLE IF NOT EXISTS public.match_tags (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  match_id text NOT NULL,
  player_id text REFERENCES public.state_players(id) ON DELETE CASCADE,
  label text NOT NULL,
  author_id text NOT NULL REFERENCES public.state_players(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT match_tags_label_length CHECK (char_length(label) BETWEEN 1 AND 12)
);

-- One copy of a tag per author per subject. COALESCE folds the match-level NULL into one bucket.
CREATE UNIQUE INDEX IF NOT EXISTS match_tags_one_per_author
  ON public.match_tags (match_id, COALESCE(player_id, ''), label, author_id);
CREATE INDEX IF NOT EXISTS match_tags_player_idx ON public.match_tags (player_id) WHERE player_id IS NOT NULL;

-- Same posture as every other operational table: server-side connection only, deny-by-default for
-- the Supabase Data API roles. See 20260826000000_harden_public_rls.sql.
REVOKE ALL ON public.match_tags FROM PUBLIC, anon, authenticated;
ALTER TABLE public.match_tags ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "deny_data_api_clients" ON public.match_tags;
CREATE POLICY "deny_data_api_clients" ON public.match_tags
  AS PERMISSIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);
