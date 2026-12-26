import { registerHooks } from 'node:module';
registerHooks({ resolve: (s, c, n) => n(s.startsWith('.') && !/\.\w+$/.test(s) ? s + '.ts' : s, c) });
const { ventesAutour } = await import('./src/api/ventes.ts');
const f0=globalThis.fetch; let oct=0,brut=0,nb=0,codes={};
globalThis.fetch=async(u,o)=>{const r=await f0(u,o);if(String(u).includes('geo-dvf')){nb++;codes[r.status]=(codes[r.status]??0)+1;if(!globalThis.H)globalThis.H=[...r.headers].filter(([k])=>/encod|length|cache|modif/.test(k)).join(' ; ');oct+=+(r.headers.get('content-length')||0);const t=await r.text();if(r.ok)brut+=t.length;return {ok:r.ok,status:r.status,text:async()=>t}}return r};
for(const [n,p,m] of [['Le Rheu',[-1.795,48.102]],['Rennes',[-1.68,48.11]],['Toulouse',[1.444,43.604]],['Paris 15',[2.295,48.841]],['Lyon 3',[4.86,45.757]],['Marseille 8',[5.385,43.27]],['Nice',[7.265,43.703]],['Ajaccio',[8.737,41.927]],['Saint-Denis Réunion',[55.448,-20.88]],['Montsûrs (rural)',[-0.55,48.135]],['Strasbourg',[7.75,48.58]]]){
 oct=brut=nb=0;codes={};const t=Date.now();
 try{const r=await ventesAutour(p,500);const ms=Date.now()-t,t2=Date.now();const r2=await ventesAutour(p,1500).catch(e=>({nombre:e.message}));
 let vieux='';try{const v=await (await f0(`https://parcelle360-api.digidix44600.workers.dev/v1/ventes?lon=${p[0]}&lat=${p[1]}&rayon=500&depuis=${new Date().getFullYear()-5}`)).json();vieux=`ANCIEN ${v.nombre} complet=${v.couverture?.complete} maison=${v.stats?.maison?.medianeM2} appt=${v.stats?.appartement?.medianeM2}`}catch(e){vieux=String(e)}
 console.log('MES',n,`ventes=${r.nombre} complet=${r.couverture.complete} jusquau=${r.jusquau} maison=${r.stats.maison?.medianeM2} appt=${r.stats.appartement?.medianeM2} | fichiers=${nb} ${JSON.stringify(codes)} recu=${(oct/1e6).toFixed(2)}Mo brut=${(brut/1e6).toFixed(2)}Mo ${ms}ms ; 1500m=${r2.nombre} ${Date.now()-t2}ms | ${vieux}`)}
 catch(e){console.log('MES',n,'ERREUR',e.message,JSON.stringify(codes))}}
console.log('MES entêtes',globalThis.H);
