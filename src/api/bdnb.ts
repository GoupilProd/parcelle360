// Base de données nationale des bâtiments (CSTB), groupes reliés au cadastre.
import { getJson, qs } from './http';
const BASE='https://api.bdnb.io/v1/bdnb/donnees';
const text=(v:unknown)=>typeof v==='string'&&v.trim()?v.trim():null;
const num=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)&&v>=0?v:null;
export type Group = { id:string; usage:string|null; year:number|null; homes:number|null; floors:number|null; footprint:number|null; wall:string|null; roof:string|null; rnb:string[] };
export type BdnbResult = { groups:Group[]; partial:boolean; rnbUnavailable:boolean };
export async function buildingGroups(idu:string):Promise<BdnbResult>{
  if(!/^[A-Z0-9]{12,17}$/i.test(idu))throw new Error('Identifiant cadastral non reconnu');
  const raw=await getJson<Record<string,unknown>[]>(BASE+'/batiment_groupe_complet/parcelle?'+qs({
    parcelle_id:'eq.'+idu,limit:20,
    select:'batiment_groupe_id,usage_niveau_1_txt,annee_construction,nb_log,nb_niveau,surface_emprise_sol,mat_mur_txt,mat_toit_txt',
  }),18000);
  if(!Array.isArray(raw))throw new Error('Réponse BDNB invalide');
  const groups:Group[]=raw.filter(x=>typeof x.batiment_groupe_id==='string'&&/^bdnb-bg-[A-Z0-9-]+$/i.test(x.batiment_groupe_id)).map(x=>({
    id:String(x.batiment_groupe_id),usage:text(x.usage_niveau_1_txt),year:num(x.annee_construction),homes:num(x.nb_log),floors:num(x.nb_niveau),
    footprint:num(x.surface_emprise_sol),wall:text(x.mat_mur_txt),roof:text(x.mat_toit_txt),rnb:[],
  }));
  const partial=raw.length>=20||groups.length!==raw.length;
  let rnbUnavailable=false;
  if(groups.length){
    try{
      const ids=groups.map(g=>'"'+g.id+'"').join(',');
      const associations=await getJson<Record<string,unknown>[]>(BASE+'/batiment_construction?'+qs({
        batiment_groupe_id:'in.('+ids+')',select:'batiment_groupe_id,rnb_id',limit:250,
      }),12000);
      if(!Array.isArray(associations))throw new Error('Réponse RNB invalide');
      for(const row of associations){
        const g=groups.find(g=>g.id===row.batiment_groupe_id);
        if(g&&typeof row.rnb_id==='string'&&row.rnb_id&&!g.rnb.includes(row.rnb_id))g.rnb.push(row.rnb_id);
      }
      rnbUnavailable=associations.length>=250;
    } catch { rnbUnavailable=true; }
  }
  return {groups,partial,rnbUnavailable};
}
