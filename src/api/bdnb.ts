// Base de données nationale des bâtiments (CSTB), groupes reliés au cadastre.
// L'accès libre est limité à un nombre de demandes par mois : une seule demande par parcelle,
// uniquement quand la personne le demande, et la réponse reste 90 jours sur le téléphone.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ApiError, getJson, qs } from './http';
const BASE='https://api.bdnb.io/v1/bdnb/donnees';
const text=(v:unknown)=>typeof v==='string'&&v.trim()?v.trim():null;
const num=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)&&v>=0?v:null;
export type Group = { id:string; usage:string|null; year:number|null; homes:number|null; floors:number|null; footprint:number|null; wall:string|null; roof:string|null };
export type BdnbResult = { groups:Group[]; partial:boolean };
const CLE='parcelle360:bdnb',DUREE=90*86400_000,MAX=60;
type Garde=Record<string,{t:number;r:BdnbResult}>;
const lireGarde=():Promise<Garde>=>AsyncStorage.getItem(CLE).then(v=>v?JSON.parse(v) as Garde:{}).catch(()=>({}));
export const limiteAtteinte=(e:unknown)=>e instanceof ApiError&&e.status===429;

export async function buildingGroups(idu:string):Promise<BdnbResult>{
  const connu=(await lireGarde())[idu];
  if(connu&&Date.now()-connu.t<DUREE)return connu.r;
  const r=await demander(idu);
  const garde=await lireGarde();
  garde[idu]={t:Date.now(),r};
  const recents=Object.entries(garde).sort((a,b)=>b[1].t-a[1].t).slice(0,MAX);
  AsyncStorage.setItem(CLE,JSON.stringify(Object.fromEntries(recents))).catch(()=>{});
  return r;
}

async function demander(idu:string):Promise<BdnbResult>{
  if(!/^[A-Z0-9]{12,17}$/i.test(idu))throw new Error('Identifiant cadastral non reconnu');
  const raw=await getJson<Record<string,unknown>[]>(BASE+'/batiment_groupe_complet/parcelle?'+qs({
    parcelle_id:'eq.'+idu,limit:20,
    select:'batiment_groupe_id,usage_niveau_1_txt,annee_construction,nb_log,nb_niveau,surface_emprise_sol,mat_mur_txt,mat_toit_txt',
  }),18000);
  if(!Array.isArray(raw))throw new Error('Réponse BDNB invalide');
  const groups:Group[]=raw.filter(x=>typeof x.batiment_groupe_id==='string'&&/^bdnb-bg-[A-Z0-9-]+$/i.test(x.batiment_groupe_id)).map(x=>({
    id:String(x.batiment_groupe_id),usage:text(x.usage_niveau_1_txt),year:num(x.annee_construction),homes:num(x.nb_log),floors:num(x.nb_niveau),
    footprint:num(x.surface_emprise_sol),wall:text(x.mat_mur_txt),roof:text(x.mat_toit_txt),
  }));
  const partial=raw.length>=20||groups.length!==raw.length;
  return {groups,partial};
}
