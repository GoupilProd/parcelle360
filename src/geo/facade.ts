export type Repere = { x:number; y:number; rang:0|1|2|'porte' };
export type Facade = { reperes:Repere[]; complete:boolean };

export function ajouterRepere(points:Repere[], p:Repere) {
  if (![p.x,p.y].every(x=>Number.isFinite(x) && x>=0 && x<=1)) return points;
  const autres = p.rang==='porte' ? points.filter(v=>v.rang!=='porte') : points;
  if (autres.some(v=>Math.hypot(p.x-v.x,p.y-v.y)<.022)) return points;
  return [...autres,p];
}

export function comparerFacades(a:Facade,b:Facade):string {
  if (!a.complete || !b.complete)
    return 'Comparaison en attente. Si la façade est masquée, coupée ou vue de biais, laissez le relevé incomplet.';
  const niveaux = [0,1,2] as const;
  const compte = (f:Facade)=>niveaux.map(n=>f.reperes.filter(r=>r.rang===n).length);
  const x = compte(a), y = compte(b);
  if (!x.some(Boolean) || !y.some(Boolean)) return 'Indiquez les fenêtres sur les deux vues.';
  const i=x.findIndex((n,j)=>n!==y[j]);
  if (i>=0) return 'Nombre différent '+['au rez-de-chaussée','au premier étage','au deuxième étage'][i]+
    ' ('+x[i]+' sur l’annonce, '+y[i]+' sur la rue). Vérifiez les ouvertures.';
  const porte = [a,b].every(f=>f.reperes.some(p=>p.rang==='porte'));
  const axes = (f:Facade)=>{
    const points = f.reperes.filter(p=>porte || p.rang!=='porte');
    if (points.length<3 || points.some(p=>!Number.isFinite(p.x) || p.x<0 || p.x>1)) return null;
    const min=Math.min(...points.map(p=>p.x)), largeur=Math.max(...points.map(p=>p.x))-min;
    if (largeur<.15) return null;
    // Un repère horizontal commun à tous les étages, invariant au recadrage.
    return [...niveaux,'porte' as const].flatMap(n=>points.filter(p=>p.rang===n)
      .map(p=>({rang:n,x:(p.x-min)/largeur})).sort((l,r)=>l.x-r.x));
  };
  const gauche=axes(a), droite=axes(b);
  if (!gauche || !droite || gauche.length!==droite.length) return 'Même nombre par niveau. Il faut trois repères assez espacés pour comparer leur disposition.';
  if (gauche.some((p,j)=>p.rang!==droite[j].rang || Math.abs(p.x-droite[j].x)>.12))
    return 'Même nombre par niveau, mais les alignements ou les espacements diffèrent. Vérifiez la perspective.';
  return 'Disposition horizontale similaire pour '+x.reduce((s,n)=>s+n,0)+' fenêtres'+
    (porte?' et la porte':'')+'. Plusieurs maisons peuvent avoir la même façade.';
}
