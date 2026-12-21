export type Repere = { x:number; y:number; ton?:number; w?:number; h?:number; rang:0|1|2|'porte' };
export type Facade = { reperes:Repere[]; complete:boolean; auto?:boolean; apercu?:Ouverture[] };

export function ajouterRepere(points:Repere[], p:Repere) {
  if (![p.x,p.y].every(x=>Number.isFinite(x) && x>=0 && x<=1)) return points;
  const autres = p.rang==='porte' ? points.filter(v=>v.rang!=='porte') : points;
  if (autres.some(v=>Math.hypot(p.x-v.x,p.y-v.y)<.022)) return points;
  return [...autres,p];
}

export function comparerFacades(a:Facade,b:Facade):string {
  if (!a.complete || !b.complete)
    return 'Comparaison en attente. Si la façade est masquée, coupée ou vue de biais, laissez le relevé incomplet.';
  return disposition(a,b);
}

const niveaux = [0,1,2] as const;
function axes(f:Facade,porte:boolean) {
  const points = f.reperes.filter(p=>porte || p.rang!=='porte');
  if (points.length<3 || points.some(p=>!Number.isFinite(p.x) || p.x<0 || p.x>1)) return null;
  const min=Math.min(...points.map(p=>p.x)), largeur=Math.max(...points.map(p=>p.x))-min;
  if (largeur<.15) return null;
  // Un repère horizontal commun à tous les étages, invariant au recadrage.
  return [...niveaux,'porte' as const].flatMap(n=>points.filter(p=>p.rang===n)
    .map(p=>({rang:n,x:(p.x-min)/largeur})).sort((l,r)=>l.x-r.x));
}

export function axesVisibles(f?:Facade) {
  if (!f || (!f.complete && !f.auto) || f.apercu) return null;
  return axes(f,false);
}

function disposition(a:Facade,b:Facade):string {

  const compte = (f:Facade)=>niveaux.map(n=>f.reperes.filter(r=>r.rang===n).length);
  const x = compte(a), y = compte(b);
  if (!x.some(Boolean) || !y.some(Boolean)) return 'Indiquez les fenêtres sur les deux vues.';
  const i=x.findIndex((n,j)=>n!==y[j]);
  if (i>=0) return 'Nombre différent '+['au rez-de-chaussée','au premier étage','au deuxième étage'][i]+
    ' ('+x[i]+' sur l’annonce, '+y[i]+' sur la rue). Vérifiez les ouvertures.';
  const porte = [a,b].every(f=>f.reperes.some(p=>p.rang==='porte'));
  const gauche=axes(a,porte), droite=axes(b,porte);
  if (!gauche || !droite || gauche.length!==droite.length) return 'Même nombre par niveau. Il faut trois repères assez espacés pour comparer leur disposition.';
  if (gauche.some((p,j)=>p.rang!==droite[j].rang || Math.abs(p.x-droite[j].x)>.12))
    return 'Même nombre par niveau, mais les alignements ou les espacements diffèrent. Vérifiez la perspective.';
  return 'Disposition horizontale similaire pour '+x.reduce((s,n)=>s+n,0)+' fenêtres'+
    (porte?' et la porte':'')+'. Plusieurs maisons peuvent avoir la même façade.';
}

export type Ouverture = {ton?:number; x:number; y:number; w:number; h:number; porte:0|1};

// Le niveau zéro désigne la rangée visible la plus basse, sans certitude sur le RDC.
export function proposerFacade(boxes?:Ouverture[]|null):Facade|undefined {
  if (!boxes?.length || boxes.length>80 || boxes.some(({x,y,w,h,porte})=>
    ![x,y,w,h].every(Number.isFinite) || w<=0 || h<=0 ||
    x<w/2-1e-6 || x+w/2>1.000001 || y<h/2-1e-6 || y+h/2>1.000001 ||
    (porte!==0 && porte!==1))) return;
  const portes=boxes.filter(o=>o.porte);
  const fenetres=boxes.filter(o=>!o.porte).sort((a,b)=>b.y-a.y);
  const reperes:Repere[]=[];
  let base:Ouverture|undefined;
  let rang=0;
  let fiable=fenetres.length>=3 && portes.length<=1 && boxes.every(o=>
    o.x-o.w/2>.005 && o.x+o.w/2<.995 && o.y-o.h/2>.005 && o.y+o.h/2<.995);
  for (const o of fenetres) {
    if (!base) base=o;
    const distance=(base.y-o.y)/Math.max(base.h,o.h);
    if (distance>.38) {
      if (distance<.85) fiable=false;
      base=o;
      rang++;
    }
    if (rang>2) return {reperes:[],complete:false,apercu:boxes};
    if (Math.min(base.h,o.h)<.55*Math.max(base.h,o.h)) fiable=false;
    reperes.push({ton:o.ton,x:o.x,y:o.y,w:o.w,h:o.h,rang:rang as 0|1|2});
  }
  if (portes.length===1) {
    const {x,y,w,h}=portes[0];
    if (fenetres.length && y<fenetres[0].y-h*.25) fiable=false;
    reperes.push({x,y,w,h,rang:'porte'});
  }
  if (portes.length>1) return {reperes,complete:false,apercu:boxes};
  return reperes.length ? {reperes,complete:false,auto:fiable} : undefined;
}

export function suggestion(a?:Facade,b?:Facade) {
  if (!a || !b) return null;
  if (a.complete && b.complete) return comparerFacades(a,b);
  if (!(a.complete || a.auto) || !(b.complete || b.auto)) return null;
  const compte=(f:Facade,n:number)=>f.reperes.filter(r=>r.rang===n).length;
  if ([0,1,2].some(n=>compte(a,n)!==compte(b,n)))
    return 'Les nombres de fenêtres visibles diffèrent. Certaines peuvent être masquées.';
  // Une porte supposée est trop incertaine pour servir de point d’ancrage.
  const sansPorte=(f:Facade)=>({...f,reperes:f.reperes.filter(r=>r.rang!=='porte')});
  return 'Estimation sur les rangées visibles · '+disposition(sansPorte(a),sansPorte(b));
}

export function corriger(points:Repere[],p:Repere) {
  const touche=points.find(v=>Math.abs(p.x-v.x)<=Math.max(.022,(v.w??0)/2) &&
    Math.abs(p.y-v.y)<=Math.max(.022,(v.h??0)/2));
  if (!touche) return ajouterRepere(points,p);
  const reste=points.filter(v=>v!==touche);
  return touche.rang===p.rang ? reste : ajouterRepere(reste,{...touche,rang:p.rang});
}
