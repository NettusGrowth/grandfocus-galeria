export const packages=Object.freeze({palco:{name:'Palco',cents:4900,stage:true},miniensaio:{name:'Miniensaio',cents:7900,stage:false},completa:{name:'Completa',cents:9900,stage:true}});
export const money=cents=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(cents/100);
export function normalizePhone(value){let s=String(value||'').replace(/\D/g,'');if(s.startsWith('55')&&s.length>11)s=s.slice(2);return s}
export function validate(p){const pkg=Object.hasOwn(packages,p.pacote)?packages[p.pacote]:null, name=String(p.nome||'').trim(), dancer=String(p.bailarino||'').trim(),group=String(p.grupo||'').trim(),phone=normalizePhone(p.whatsapp);
if(name.length<2||name.length>120||dancer.length<2||dancer.length>120||group.length<2||group.length>180||!(/^[1-9]{2}\d{8,9}$/).test(phone)||!pkg||!['pix','credito'].includes(p.preferencia)||p.responsavel!==true||p.aceite!==true||String(p.company_website||'').trim())throw new Error('Confira os campos obrigatórios e o WhatsApp com DDD.');
const coreografias=pkg.stage?String(p.coreografias||'').trim():'';if(coreografias.length>1200)throw new Error('Informe até 1.200 caracteres nas coreografias.');
return {nome:name,bailarino:dancer,grupo:group,whatsapp:phone,pacote:p.pacote,preferencia:p.preferencia,pagamento:'a_pagar',coreografias,responsavel:true,aceite:true,company_website:''};
}