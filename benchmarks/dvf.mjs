import {Buffer} from 'node:buffer';
import {execFileSync} from 'node:child_process';
import {gunzipSync} from 'node:zlib';
import {associer, diagnosticsAnnonce} from '../src/api/diagnosticsAnnonce.ts';
import {comparerDiagnostic} from '../src/geo/diagnosticAnnonce.ts';
import {pointsTerrain} from '../src/geo/concordance.ts';

async function cadastre(code){
  const path=code.slice(0,2)+'/'+code+'/cadastre-'+code+'-parcelles.json.gz';
  const res=await fetch('https://cadastre.data.gouv.fr/data/etalab-cadastre/latest/geojson/communes/'+path,{signal:AbortSignal.timeout(25000)});
  if(!res.ok) throw Error('PCI '+res.status);
  const bytes=Buffer.from(await res.arrayBuffer());
  const data=JSON.parse((bytes[0]===31?gunzipSync(bytes):bytes).toString());
  return data.features.filter(f=>f.geometry && f.properties.id && f.properties.contenance>0)
    .map(f=>({idu:f.properties.id,terrain:Number(f.properties.contenance),geometry:f.geometry}));
}

// Mesure du prétri uniquement. La surface fiscale DVF est un indicateur imparfait.
export async function mesureDvf(exclus){
  const villes=JSON.parse(execFileSync('python3',['benchmarks/ventes.py',...exclus],{encoding:'utf8',timeout:260000}));
  const poids=[0,.25,.5,1,1.5];
  const groupe=()=>({communes:0,n:0,connues:0,proches:0,dpe:0,partiel:0,
    scores:poids.map(k=>({k,seul:0,top3:0,top60:0}))});
  const fit=groupe(),test=groupe();
  console.log('DVF éligibles',villes.reduce((n,[,rows])=>n+rows.length,0));
  for(const [code,rows] of villes){
    const g=['35','44','56','49'].includes(code.slice(0,2))?fit:test;
    g.n+=rows.length;
    try{
      const parcelles=await cadastre(code);
      const ids=new Set(parcelles.map(p=>p.idu));
      const {liste,partiel}=await diagnosticsAnnonce(code);
      const liens=associer(liste,parcelles);
      g.communes++;
      if(partiel) g.partiel++;
      for(const [id,t,habitable] of rows){
        if(!ids.has(id)) continue;
        g.connues++;
        const cible=Math.round(t/10)*10, marge=cible*.05;
        const candidats=parcelles.filter(p=>Math.abs(p.terrain-cible)<=marge)
          .map(p=>({id:p.idu,a:pointsTerrain(Math.abs(p.terrain-cible)/marge,true),
            b:comparerDiagnostic({habitable},liens.get(p.idu)??null).points}));
        const ref=candidats.find(p=>p.id===id);
        if(!ref) continue;
        g.proches++;
        if(liens.get(id)?.habitable) g.dpe++;
        for(const s of g.scores){
          const rang=candidats.filter(p=>p.a+s.k*p.b>=ref.a+s.k*ref.b).length;
          if(rang===1) s.seul++;
          if(rang<=3) s.top3++;
          if(rang<=60) s.top60++;
        }
      }
    }catch(e){console.log('DVF erreur',code,e.message.slice(0,70));}
  }
  const choix=fit.proches?fit.scores.slice().sort((x,y)=>y.top3-x.top3||y.seul-x.seul)[0].k:null;
  console.log('DVF apprentissage',JSON.stringify(fit));
  console.log('DVF validation',choix,JSON.stringify(test));
}
