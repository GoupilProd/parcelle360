// Rapport PDF d'une parcelle : une page HTML imprimée en PDF par expo-print, puis partagée.
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { parcelLabel, type Parcel } from '../api/cadastre';
import { ZONE_TYPE_LABEL } from '../api/urbanisme';
import { DPE_COLORS } from '../api/dpe';
import { formatEuros, TYPE_LABEL } from '../api/ventes';
import { permisTitre } from '../api/permis';
import type { ParcelData } from '../state/useParcelData';
import { potentielDe, repondre } from '../geo/analyse';
import { formatM2 } from '../geo/geometry';

const esc = (v: unknown) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const dateFr = (raw: string) => {
  const iso = /^\d{8}$/.test(raw) ? `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6)}` : raw;
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('fr-FR');
};

function section(title: string, body: string) {
  return `<section><h2>${esc(title)}</h2>${body}</section>`;
}

function rows(list: [string, string][]) {
  return `<table class="kv">${list.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</table>`;
}

function bullets(list: string[], cls = '') {
  return list.length ? `<ul class="${cls}">${list.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '';
}

export function rapportHtml(parcel: Parcel, data: ParcelData, ces?: number | null): string {
  const adr = data.address.status === 'ok' && data.address.data ? data.address.data.label : null;
  const titre = adr ? `${adr}, ${parcel.communeName}` : `${parcel.communeName}`;
  const terrain = parcel.contenance ?? data.computedAreaM2;
  const pot = potentielDe(parcel, data, ces);
  const parts: string[] = [];

  // Identité
  parts.push(
    section(
      'La parcelle',
      rows([
        ['Référence', `${parcel.codeInsee} · section ${parcel.section} · n° ${parcel.numero}`],
        ['Identifiant', parcel.idu],
        ['Surface cadastrale', parcel.contenance ? formatM2(parcel.contenance) : 'non renseignée'],
        ['Surface mesurée sur plan', formatM2(data.computedAreaM2)],
        ...(adr ? ([['Adresse la plus proche', adr]] as [string, string][]) : []),
      ]),
    ),
  );

  // Potentiel
  if (pot) {
    const pct = Math.round(pot.batiPct * 100);
    parts.push(
      section(
        'Simulation d’emprise au sol',
        `<div class="kpis">
          <div><span>Terrain</span><b>${esc(formatM2(terrain))}</b></div>
          <div><span>Bâti</span><b>${esc(formatM2(pot.batiM2))} · ${pct} %</b></div>
          <div class="l"><span>Libre</span><b>${esc(formatM2(pot.libreM2))}</b></div>
          <div class="g"><span>Emprise simulée</span><b>${pot.empriseRestanteM2 == null ? 'Non déterminée' : '≈ ' + esc(formatM2(pot.empriseRestanteM2))}</b></div>
        </div>
        <div class="bar"><i style="width:${pct}%"></i></div>
        <p>Potentiel <b>${esc(pot.level.toLowerCase())}</b>. ${esc(pot.explication)}</p>`,
      ),
    );
  }

  // Urbanisme
  if (data.zoning.status === 'ok') {
    const z = data.zoning.data;
    const zone =
      z.status === 'zone'
        ? `${z.libelle ?? ''}${z.type ? ` : ${ZONE_TYPE_LABEL[z.type].toLowerCase()}` : ''}`
        : z.status === 'rnu'
          ? "Règlement national d'urbanisme (pas de PLU)"
          : 'Aucune zone publiée';
    let body = rows([
      ['Zone', zone],
      ...(z.libelleLong ? ([['Libellé', z.libelleLong]] as [string, string][]) : []),
      ...(z.dateApprobation ? ([['Document approuvé le', dateFr(z.dateApprobation)]] as [string, string][]) : []),
    ]);
    if (data.permis.status === 'ok' && data.permis.data.length) {
      body += `<h3>Permis créant des logements à proximité</h3>${bullets(
        data.permis.data.slice(0, 8).map(
          (p) => `${p.surSameParcel ? '[Sur cette parcelle] ' : ''}${permisTitre(p)} · ${p.adresse || p.parcelle} · ${p.etat}${p.date ? `, ${dateFr(p.date)}` : ''}`,
        ),
      )}`;
    }
    parts.push(section('Urbanisme', body));
  }

  // Risques
  if (data.risks.status === 'ok') {
    const r = data.risks.data;
    parts.push(
      section(
        'Risques',
        r.items.length
          ? `<table class="list">${r.items
              .map((i) => `<tr><td>${esc(i.name)}</td><td class="lvl ${i.tone}">${esc(i.level)}</td></tr>`)
              .join('')}</table>`
          : '<p>Aucun risque retourné par cette consultation. Cela ne garantit pas l’absence de risque : consultez le rapport officiel.</p>',
      ),
    );
  }

  // DPE
  if (data.dpe.status === 'ok' && data.dpe.data.length) {
    parts.push(
      section(
        'DPE à proximité (rattachement non confirmé)',
        `<table class="list">${data.dpe.data
          .slice(0, 6)
          .map(
            (d) =>
              `<tr><td><span class="dpe" style="background:${DPE_COLORS[d.energy] ?? '#999'}">${esc(d.energy)}</span></td><td>${esc(
                [d.type, d.surface ? `${Math.round(d.surface)} m²` : '', d.address].filter(Boolean).join(' · '),
              )}</td><td>${esc(dateFr(d.date))}</td></tr>`,
          )
          .join('')}</table>`,
      ),
    );
  }

  // Ventes
  if (data.ventes.status === 'ok') {
    const v = data.ventes.data;
    const stats = (['maison', 'appartement', 'terrain'] as const)
      .filter((t) => v.stats[t])
      .map((t) => `<div><span>${esc(TYPE_LABEL[t])}s</span><b>${v.stats[t]!.medianeM2.toLocaleString('fr-FR')} €/m²</b><em>${v.stats[t]!.nombre} ventes</em></div>`)
      .join('');
    const liste = v.ventes
      .filter((x) => x.type !== 'autre')
      .slice(0, 10)
      .map(
        (x) =>
          `<tr><td>${esc(TYPE_LABEL[x.type])}${x.surface ? ` ${Math.round(x.surface)} m²` : ''}${x.terrain ? ` · terrain ${Math.round(x.terrain)} m²` : ''}</td><td>${esc(
            x.adresse,
          )}</td><td class="r">${esc(formatEuros(x.valeur))}</td><td>${esc(x.date.slice(0, 7))}</td></tr>`,
      )
      .join('');
    parts.push(
      section(
        `Ventes à moins de ${v.rayon} m (5 dernières années)`,
        `${v.couverture?.complete === false ? '<p>Couverture partielle du secteur.</p>' : ''}${stats ? `<div class="kpis">${stats}</div>` : ''}${liste ? `<table class="list">${liste}</table>` : ''}`,
      ),
    );
  }

  // Vigilance
  const vig = repondre('vigilance', parcel, data);
  parts.push(section('Points de vigilance', bullets(vig.alertes, 'warn') + bullets(vig.lignes)));

  const today = new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Parcelle ${esc(parcelLabel(parcel))}</title>
<style>
@page{margin:28px}
*{box-sizing:border-box}
body{font-family:-apple-system,Roboto,'Helvetica Neue',Arial,sans-serif;color:#1D2B64;font-size:11.5pt;line-height:1.45;margin:0}
header{background:#1D2B64;color:#fff;padding:18px 22px;border-radius:6px;margin-bottom:16px}
header small{color:#DDE2F3;font-weight:700;font-size:9pt}
header h1{margin:4px 0 2px;font-size:20pt;line-height:1.15}
header p{margin:0;color:#DDE2F3;font-size:10pt}
section{margin:0 0 14px;page-break-inside:avoid}
h2{font-size:13pt;margin:0 0 8px;padding-bottom:4px;border-bottom:2px solid #1D2B64}
h3{font-size:11pt;margin:10px 0 4px}
table{width:100%;border-collapse:collapse}
.kv th{text-align:left;font-weight:400;color:#525C85;padding:4px 8px 4px 0;width:42%}
.kv td{font-weight:600;padding:4px 0}
.list td{padding:5px 6px;border-bottom:1px solid #C3C8DC;vertical-align:top}
.r{text-align:right;font-weight:700;white-space:nowrap}
.kpis{display:flex;gap:8px;margin:4px 0 8px}
.kpis div{flex:1;background:#EDF0F9;border-radius:4px;padding:8px 10px}
.kpis div.g{background:#FFD642;color:#1D2B64}
.kpis div.l{background:#DCE9CB;color:#1D2B64}
.kpis span,.kpis em{display:block;font-size:9pt;color:#525C85;font-style:normal}
.kpis b{font-size:12pt}
.bar{height:10px;border:1px solid #1D2B64;background:#DCE9CB;overflow:hidden;margin-bottom:6px}
.bar i{display:block;height:100%;background:#F4BDB8}
.lvl{text-align:right;font-weight:700;white-space:nowrap}
.lvl.high{color:#A3243F}.lvl.mid{color:#7A4300}.lvl.ok{color:#1D2B64}.lvl.info{color:#3A4679}
.dpe{display:inline-block;width:22px;text-align:center;color:#fff;font-weight:800;border-radius:4px}
ul{margin:4px 0 8px;padding-left:18px}
ul.warn li{color:#7A4300;font-weight:600}
footer{margin-top:18px;font-size:9pt;color:#525C85;border-top:1px solid #C3C8DC;padding-top:8px}
</style></head><body>
<header><small>Rapport Parcelle360, parcelle ${esc(parcelLabel(parcel))}</small><h1>${esc(titre)}</h1><p>Établi le ${esc(today)} à partir des données publiques</p></header>
${parts.join('\n')}
<footer>Sources : cadastre (DGFiP, Etalab, API Carto IGN), BD TOPO (IGN), Géoportail de l'urbanisme, Géorisques, ADEME (DPE), DVF (DGFiP), Sitadel (SDES). Données sous Licence Ouverte 2.0.
Document indicatif : il ne remplace ni le certificat d'urbanisme, ni l'état des risques officiel, ni l'avis d'un notaire ou d'un géomètre. Aucun nom de propriétaire n'est affiché.</footer>
</body></html>`;
}

/** Crée le PDF et ouvre le menu de partage du téléphone (enregistrer, envoyer par mail…). */
export async function partagerRapport(parcel: Parcel, data: ParcelData, ces?: number | null): Promise<void> {
  const { uri } = await Print.printToFileAsync({ html: rapportHtml(parcel, data, ces), width: 595, height: 842 });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: `Rapport parcelle ${parcelLabel(parcel)}` });
  } else {
    throw new Error('Partage indisponible sur cet appareil');
  }
}
