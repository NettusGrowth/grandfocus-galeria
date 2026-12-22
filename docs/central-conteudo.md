# Grand Focus Studio - Central de Conteudo

## Integration decision

The module is additive and isolated: `/central-conteudo/` is embedded in the existing
Grand Focus administrator and school views with a thin navigation adapter. It reuses the
same Supabase Auth session, the existing photo `fotos` rows and the current R2 signing
endpoint. It does not create a separate login or copy photography originals.

**Deployment order**

1. Review and approve the code and the new additive migration.
2. Run `npm run build` and a browser smoke test in a preview environment.
3. Apply `supabase/sql/113_central_conteudo.sql` exactly once in Supabase; this adds four
   isolated tables, associated RLS, an invoker-only photo-link RPC, and six private drafts.
4. Confirm only Daiane's existing owner account has explicit access to the enabled
   initial project; all other customers should see no new menu entry.
5. Deploy the frontend to production after verifying the browser tests.
6. In the admin module, attach the real pictures and write publication captions.
   Only then change a publication status from Rascunho to Disponivel.

**What is protected**

- `auth.users`, `perfis`, `escolas`, `fotos`, R2 objects, selection and orders are not
  changed by the new module or migration.
- All module tables have RLS. Only the `admin` / `super_admin` role may INSERT,
  UPDATE, or DELETE any module rows. Clients get read-only access to projects explicitly
  shared with their existing `auth.uid()`.
- Draft/archived items are never visible to clients. `em_producao` is visible only
  if both the publication preview flag and the client's preview grant are enabled.
- Attached photo links are subject to the existing `public.fotos` RLS policy and to
  the same R2 `storage_paths_visiveis_lote` authorization. Guessing IDs/URLs must not
  bypass either check. Unavailable photos are skipped gracefully.
- Removing media from a publication only deletes a join row, never a `fotos` row.
- Atomic `gf_conteudo_salvar_fotos` commits all link changes in one transaction.
- Photos are loaded on demand using thumbnails and a short-lived signed URL cache;
  image signing uses batches up to 80 keys and no originals are downloaded for grids.

## Initial client

Real school ID: `df67b29b-8b75-4967-b7dd-3ed9e0613395` (Estudio Fada Acucarada).
Real Daiane user ID: `af80575a-efd9-481f-9e21-75471fa5d50e`.
Initial event: `08e5a9d2-8a5c-42c2-8329-ece720438bea` (Jardim Encantado 2026).

The migration creates six **Rascunho** publications, with titles, descriptions,
objectives, destinations and collaboration guidance from the provided brief. It
intentionally creates no photo references, dates or complete captions because these
must be selected/approved by the administrators from real assets.

## Rollback

Before production release, revert the feature branch deployment if the preview
fails. No pre-existing tables or media are touched.

After the database migration, disabling the project (`ativo=false`) hides it from all
clients immediately. Remove the navigation adapter from the frontend if a rollback
is needed. Keep the new four content tables and their records for audit/recovery;
do **not** drop them or delete photos during a rollback.

## Browser smoke test checklist

- [ ] Existing super-admin login and all old tabs work.
- [ ] Daiane sees the new Central menu. A different school owner and a parent do not.
- [ ] Daiane cannot query another project's posts via forged IDs.
- [ ] Daiane cannot write/update/delete a content project or post.
- [ ] Daiane sees only Disponivel/Publicado posts, plus pre-production explicitly enabled.
- [ ] Admin creates, edits, clones and archives a draft.
- [ ] Admin attaches one photo and a whole folder; sets cover and order; removes links.
- [ ] Original photos and their R2 files remain unchanged after removal.
- [ ] R2 signer rejects an image for a client who lacks image authorization.
- [ ] Authorized image preview, copy caption and individual/ZIP downloads work.
- [ ] Mobile menu, image grids and content details render at 375px and desktop 1440px.
- [ ] Loading and scrolling of the original gallery are not measurably regressed.

Known scope limit: the optional visual calendar is not in the first version; a date-
filtered editorial list is available. Bulk ZIP downloads are limited to 30 images
and 200 MB to reduce browser memory risk. Full captions/photos are intentionally
left to the administrator to complete with real approved materials.