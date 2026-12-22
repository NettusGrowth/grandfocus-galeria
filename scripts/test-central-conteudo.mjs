import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read = p => fs.readFileSync(new URL('../'+p, import.meta.url), 'utf8');
const html = read('central-conteudo/index.html');
const js = read('central-conteudo/studio.js');
const css = read('central-conteudo/studio.css');
const nav = read('assets/gf-central-conteudo-nav.js');
const sql = read('supabase/sql/113_central_conteudo.sql');
const build = read('scripts/build-gallery.cjs');

new vm.Script(js, {filename:'central-conteudo/studio.js'});
new vm.Script(nav, {filename:'assets/gf-central-conteudo-nav.js'});
for (const id of ['feedback','loading','content','overview','cards','admin-tools','filter-project','filter-status','filter-search','dialog','dialog-title','dialog-body','dialog-footer','admin-preview']) {
  assert.match(html,new RegExp('id="'+id+'"'),'Studio HTML missing '+id);
}
assert.match(css,/max-width:600px/,'Mobile layout is missing');
assert.match(nav,/\.from\('gf_conteudo_projetos'\)/,'Menu must query project RLS');
assert.match(nav,/\.eq\('ativo',true\)/,'Menu must require active project');
assert.match(js,/\.auth\.getSession\(\)/,'Module must reuse Supabase session');
assert.match(js,/\/functions\/v1\/r2-storage/,'Module must reuse photo signing endpoint');
assert.match(js,/\.from\('fotos'\)/,'Module must check existing photo RLS');
assert.match(js,/\.rpc\('gf_conteudo_salvar_fotos'/,'Photo links must use atomic invoker RPC');
assert.match(js,/data-shift/,'Admin must be able to reorder images');
assert.doesNotMatch(js,/service_role|sb_secret_/i,'Never expose privileged keys to client');
assert.match(sql,/enable row level security/g,'Module must enable RLS');
for (const table of ['gf_conteudo_projetos','gf_conteudo_acessos','gf_conteudo_publicacoes','gf_conteudo_fotos']) {
  assert.match(sql,new RegExp('create table if not exists public\\.'+table),'Missing table '+table);
  assert.match(sql,new RegExp('alter table public\\.'+table+' enable row level security'),'Missing RLS on '+table);
}
assert.match(sql,/for select to authenticated using[\s\S]*?permitir_previa/,'Preview needs database permissions');
assert.match(sql,/f\.id\s*=\s*gf_conteudo_fotos\.foto_id/,'Photo must pass existing RLS');
assert.match(sql,/language plpgsql security invoker/,'RPC must not bypass RLS');
assert.match(sql,/on conflict \(escola_id,nome\) do nothing/,'Seed must preserve existing project state');
assert.doesNotMatch(sql,/delete from public\.fotos|drop table public\.fotos/i,'Must not delete original photos');
assert.match(build,/gf-central-conteudo-nav\.js/,'Build must install navigation');
assert.match(build,/_gfCentralCheckMenu/,'Build must refresh menu after login');
assert.match(build,/copyTree\(studioPages, path\.join\(dist, 'central-conteudo'\)\)/,'Build must deploy pages');
console.log('Grand Focus Studio: static and security contract checks passed.');
