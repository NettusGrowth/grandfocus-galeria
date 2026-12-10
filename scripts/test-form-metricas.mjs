import assert from 'node:assert/strict';
import fs from 'node:fs';
const read=p=>fs.readFileSync(p,'utf8');
const tracker=read('contratar/metricas/tracker.js');
const dashboard=read('contratar/metricas/metricas.js');
const edge=read('supabase/functions/gf-form-metricas/index.ts');
const schema=read('supabase/sql/109_formularios_metricas_privadas.sql');
for(const path of ['contratar/fada-natal/index.html','contratar/gente-que-danca/index.html',
 'contratar/festival-de-danca-uftm-2026/index.html','contratar/entre-estacoes/index.html']){
 assert.ok(read(path).includes('/contratar/metricas/tracker.js'),path+' missing tracker');
 assert.ok(read(path).includes('tracker.js?v=20261210-leitura'),path+' must load updated shared tracker');
}
for(const path of ['contratar/fada-natal/fada.js','contratar/gente-que-danca/gente.js',
 'contratar/festival-de-danca-uftm-2026/uftm.js']){
 assert.ok(read(path).includes('window.GFMetricas?.enviado()'),path+' missing success event');
}
assert.ok(read('contratar/entre-estacoes/app.js').includes('window.GFMetricas?.checkout()'));
assert.ok(read('contratar/admin/index.html').includes('/contratar/metricas/'));
assert.ok(read('vercel.json').includes('"source":"/contratar/metricas/"'));
assert.ok(tracker.includes('document.addEventListener')&&tracker.includes('visibilitychange'));
assert.ok(!/\.value\s*(,|})/.test(tracker),'The tracker must not serialize typed values');
assert.ok(tracker.includes('navigator.globalPrivacyControl')&&tracker.includes('sem_metricas'));
assert.ok(schema.includes('enable row level security')&&schema.includes('from public,anon,authenticated'));
assert.ok(schema.includes('gf_form_metricas_resumo')&&schema.includes('gf_form_metricas_registrar'));
assert.ok(edge.includes('getUser(token)')&&edge.includes("['admin','super_admin']"));
assert.ok(dashboard.includes('gf_grupo')&&dashboard.includes('utm_source'));
assert.ok(dashboard.includes("body:JSON.stringify({action:'listar_campanhas'})"),'Painel deve listar campanhas visiveis, nao somente arquivadas');
assert.ok(!dashboard.includes('incluir_ocultas:true'),'Nao solicitar somente campanhas arquivadas');
new Function(tracker);
for(const path of ['contratar/fada-natal/fada.js','contratar/gente-que-danca/gente.js']){
 const script=read(path);
 assert.ok(script.includes("'Ver todos os horários'"),path+' must use short CTA');
 assert.ok(!/Ver todos os horários[^']*(?:ocupados|indisponíveis)/i.test(script),path+' exposes occupied slots in CTA');
}
for(const [path,version] of [
 ['contratar/fada-natal/index.html','20261208-funil-horarios2'],
 ['contratar/gente-que-danca/index.html','20261210-metricas-funil']
]){
 assert.ok(read(path).includes(version),path+' must reload updated script');
}
const fada=read('contratar/fada-natal/fada.js');
const fadaCss=read('contratar/fada-natal/fada.css');
const fadaHtml=read('contratar/fada-natal/index.html');
const metricsHtml=read('contratar/metricas/index.html');
for(const stage of ['sugestoes','botao-visivel','abriu','fechou-sem-escolha','mudou-sem-escolha','saiu-sem-escolha','selecionou-lista','selecionou-sugestao'])
 assert.ok(fada.includes("'"+stage+"'"),'Fada must track '+stage);
assert.ok(fada.includes('IntersectionObserver')&&fada.includes('pagehide'),'Track visual visibility and page exit');
assert.ok(fada.includes('listOpenedWithoutChoice=!state.slot'),'Already selected slots must not count as opening without choosing');
assert.ok(fada.includes("more.setAttribute('aria-expanded',String(state.expanded))"),'Expose list open state for accessibility');
assert.ok(fadaCss.includes('.gf-jardim-edition .gf-slots .gf-more-slots'),'Fada CTA needs subtle contrast');
assert.ok(fadaHtml.includes('20261208-botao-visivel')&&fadaHtml.includes('20261208-funil-horarios2'),'Updated assets must bypass cache');
assert.ok(metricsHtml.includes('id="slot-funnel"')&&metricsHtml.includes('20261210-gente-funil'),'Dashboard funnel must be available');
assert.ok(dashboard.includes("reportSlotFunnel(data?.acoes||[]"),'Dashboard must read segment data');
assert.ok(dashboard.includes(String.raw`-(\d{8})-`) && !dashboard.includes(String.raw`-(\\d{8})-`),'Funnel must parse the 8 digit date in event details');
for(const stage of ['botao-visivel','abriu','selecionou-lista','saiu-sem-escolha'])
 assert.ok(dashboard.includes(stage),'Dashboard must report '+stage);

const gente=read('contratar/gente-que-danca/gente.js');
const genteHtml=read('contratar/gente-que-danca/index.html');
const genteCss=read('contratar/gente-que-danca/gente.css');
for(const stage of ['form-visivel','grade-visivel','precos-visiveis','botao-visivel',
 'abriu-lista','selecionou-lista','selecionou-sugestao','saiu-sem-escolha',
 'tentou-enviar','envio-erro','envio-confirmado','pagamento-','escolheu-horario'])
 assert.ok(gente.includes(stage),'Gente must log stage '+stage);
assert.ok(gente.includes('IntersectionObserver'),'Gente must track viewable content');
assert.ok(gente.includes('expandedWithoutChoice=!chosen'),'Do not count existing selections as abandonment');
assert.ok(gente.includes('window.GFMetricas?.enviado()'),'Keep confirmed signups');
assert.ok(genteHtml.includes('gente.js?v=20261210-metricas-funil')&&genteHtml.includes('tracker.js?v=20261210-leitura'),'Ensure cache refresh');
assert.ok(genteCss.includes('.schedule-times .times-more[aria-expanded="true"]'),'Gente button keeps visible state');
assert.ok(tracker.includes("'formulario-visivel'")&&tracker.includes("'rolagem-'"),'All forms track reaching form and scroll');
assert.ok(metricsHtml.includes('id="gente-funnel"')&&metricsHtml.includes('20261210-gente-criativos'),'Dashboard must contain Gente funnel');
assert.ok(dashboard.includes('reportGenteFunnel(data?.acoes||[]'),'Dashboard must render Gente funnel');
assert.ok(dashboard.includes("'escolheu-horario':'selected'"),'Total selected sessions must not be double counted');
assert.ok(metricsHtml.includes('id="gente-error"')&&metricsHtml.includes('id="gente-list-selected"'),'Form errors and list choices must be visible');
assert.ok(metricsHtml.includes('id="message-tag"')&&dashboard.includes("url.searchParams.set('gf_grupo',identified)"),'Group and creative attribution must use distinct link tags');
new Function(gente);

console.log('Formularios Grand Focus: Gente/Fada com funis de horarios, e leitura em todos os formularios.');
