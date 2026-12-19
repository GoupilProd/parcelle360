// Script de lecture local exécuté une seule fois après le clic de l'utilisateur.
// On n'utilise jamais document.body.innerText, même en secours.
// La chaîne JS est délibérément autonome : pas de Function.toString (Hermes Release).
export function fabriquerScriptLecture(motifRecommandation: string, requestId: string): string {
  return String.raw`
(function () {
  var requestId = ${JSON.stringify(requestId)};
  var RECO = new RegExp(${JSON.stringify(motifRecommandation)});
  function send(data) {
    data.requestId = requestId;
    data.pageUrl = window.location.href;
    window.ReactNativeWebView.postMessage(JSON.stringify(data));
  }
  function clean(s) {
    return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  }
  function plain(s) {
    return String(s || '').replace(/[\s\u00a0\u202f]+/g, ' ').trim();
  }
  function recoTitle(s) {
    var v = clean(s);
    return v.length <= 180 && RECO.test(v);
  }
  function visible(el) {
    if (!el || el.hasAttribute('hidden') || el.getAttribute('aria-hidden') === 'true') return false;
    var inline = el.getAttribute('style') || '';
    if (/(?:display\s*:\s*none|visibility\s*:\s*hidden)/i.test(inline)) return false;
    if (window.getComputedStyle) {
      var computed = window.getComputedStyle(el);
      if (computed && (computed.display === 'none' || computed.visibility === 'hidden')) return false;
    }
    return true;
  }
  function label(el) {
    return ['id', 'class', 'data-testid', 'data-test', 'data-qa-id', 'aria-label'].map(function (k) {
      return el.getAttribute(k) || '';
    }).join(' ');
  }
  function recommendation(el) {
    var l = label(el);
    return /(?:recommend|suggest|similar|similair|related|cross[-_ ]?sell|other[-_ ]?(?:ads|listings|properties)|autres[-_ ]?annonces)/i.test(l)
      || recoTitle(el.getAttribute('aria-label'));
  }
  function unwanted(el) {
    return /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|SVG|IFRAME|NAV|FOOTER|ASIDE|FORM|BUTTON)$/i.test(el.tagName)
      || el.getAttribute('role') === 'dialog' || (el.tagName === 'DIALOG')
      || /(?:cookie[-_ ]?banner|consent[-_ ]?banner|ad[-_ ]?banner|advertisement)/i.test(label(el));
  }
  function eligible(el) {
    for (var n = el; n && n.nodeType === 1; n = n.parentElement) {
      if (!visible(n) || unwanted(n) || recommendation(n)) return false;
    }
    return true;
  }
  function detailLink(el, title) {
    try {
      var target = new URL(el.getAttribute('href'), window.location.href);
      var here = new URL(window.location.href);
      if (target.origin !== here.origin || target.pathname.replace(/\/$/, '') === here.pathname.replace(/\/$/, '')) return false;
      var path = target.pathname;
      // URLs de fiches connues et cartes ayant un titre chiffré, jamais l'URL de recherche.
      if (/\/(?:ad\/[^/]+\/\d+|annonce\/[^/]+|annonces\/(?:achat|vente|location)\/[^/]+\/[^/]+|detail-vente-immobilier[^/]*|annonce-immobiliere[^/]*)(?:\/|$)/i.test(path)) return true;
      var txt = plain(el.textContent);
      return txt !== title && /\b(?:maison|appartement|terrain|villa|studio)\b/i.test(txt) && /\d\s*(?:m²|m2|pi[eè]ces?|€)/i.test(txt);
    } catch (e) { return false; }
  }
  try {
    var hs = Array.prototype.slice.call(document.querySelectorAll('h1,[role="heading"][aria-level="1"]')).filter(function(el) {
      return eligible(el) && plain(el.textContent).length > 2;
    });
    if (hs.length !== 1) {
      send({error:'Impossible d’isoler le titre du bien. Ouvrez la fiche de l’annonce ou copiez uniquement son descriptif.'});
      return;
    }
    var heading = hs[0];
    var title = plain(heading.innerText || heading.textContent).slice(0, 350);
    var root = heading.closest('article,[itemtype*="RealEstateListing"],[data-qa-id="adview"],[data-testid="listing-detail"]')
      || heading.closest('main,[role="main"]');
    if (!root || root === document.body || root === document.documentElement) {
      send({title:title,text:'',scope:'title',partial:true,suggestionsIgnorees:false});
      return;
    }

    var otherCards = new Set();
    var links = Array.prototype.slice.call(root.querySelectorAll('a[href]'));
    // Trop de liens ressemble à une page de résultats, pas à une fiche simple.
    if (links.length > 500) {
      send({title:title,text:'',scope:'title',partial:true,suggestionsIgnorees:false});
      return;
    }
    links.forEach(function(a) {
      if (!eligible(a) || !detailLink(a,title)) return;
      var card = a.closest('article,li,[role="listitem"],[data-testid*="card"],[class*="card"],[class*="Card"]');
      // Ne pas supprimer l'article principal ou un ancêtre du titre.
      otherCards.add(card && card !== root && !card.contains(heading) ? card : a);
    });
    var started = false, stopped = false, ignored = false, partial = false, visited = 0, size = 0, chunks = [];
    function add(v) {
      if (!v || stopped) return;
      if (size + v.length > 10000) { partial = true; stopped = true; return; }
      chunks.push(v); size += v.length;
    }
    function walk(node) {
      if (stopped) return;
      visited++;
      if (visited > 5000) { partial = true; stopped = true; return; }
      if (node.nodeType === 3) {
        if (started) { var t = plain(node.nodeValue); if (t) add(t + ' '); }
        return;
      }
      if (node.nodeType !== 1) return;
      var el = node;
      if (el === heading) { started = true; return; }
      // Ignore tout ce qui précède le titre, même les publicités latérales.
      if (!started && !el.contains(heading)) return;
      if (!visible(el)) return;
      if (started) {
        var tag = el.tagName;
        var isHeading = /^H[1-6]$/.test(tag) || el.getAttribute('role') === 'heading';
        var shortText = (isHeading || el.childElementCount === 0) ? plain(el.innerText || el.textContent) : '';
        var anotherHeading = isHeading && clean(shortText) !== clean(title)
          && /^(?:maison|appartement|terrain|villa|studio)\b/i.test(shortText)
          && /\d\s*(?:m²|m2|pi[eè]ces?)(?!\w)/i.test(shortText);
        if (recommendation(el) || otherCards.has(el) || recoTitle(shortText) || anotherHeading || tag === 'H1') {
          ignored = true; stopped = true; return;
        }
      }
      if (started && !/^(?:FORM|NAV|ASIDE|FOOTER|SCRIPT|STYLE)$/i.test(el.tagName)) {
        // Les graphiques DPE/GES ont parfois une alternative textuelle ou une valeur sélectionnée.
        var alt = plain(el.getAttribute('aria-label') || el.getAttribute('alt') || el.getAttribute('aria-valuetext'));
        if (alt.length <= 160 && /^(?:DPE|GES|classe (?:énergie|climat|énergétique)|étiquette (?:énergie|climat)|\d+(?:[.,]\d+)?\s*(?:kwh|kg\s*co))/i.test(alt)) {
          add('\n' + alt + '\n');
        }
        if (el.getAttribute('aria-selected') === 'true' || el.getAttribute('aria-checked') === 'true') {
          var letter = plain(el.textContent);
          var group = el.closest('[role="radiogroup"],[role="listbox"],fieldset');
          var groupName = group && plain(group.getAttribute('aria-label'));
          if (/^[A-G]$/.test(letter) && /^(?:DPE|GES|classe énergie|classe climat)$/i.test(groupName)) {
            add('\n' + groupName + ' : ' + letter + '\n');
          }
        }
      }
      if (unwanted(el)) return;
      var block = /^(?:DIV|P|SECTION|ARTICLE|MAIN|LI|DL|DT|DD|H[1-6]|BR|TR|TD|TH|UL|OL|ADDRESS)$/.test(el.tagName);
      if (started && block) add('\n');
      Array.prototype.forEach.call(el.childNodes, walk);
      if (started && block) add('\n');
    }
    // Lire uniquement l'objet de la fiche courante, jamais les listes de produits.
    var fields = [];
    function structured(obj) {
      if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return;
      var kind = obj['@type'];
      if (!/^(RealEstateListing|House|SingleFamilyResidence|Apartment|Product)$/.test(kind)) return;
      var url = obj.url || obj['@id'];
      if (typeof url !== 'string' || url.charAt(0) === '#') return;
      var target = new URL(url,window.location.href), current = new URL(window.location.href);
      if (target.origin !== current.origin || target.pathname !== current.pathname || target.search !== current.search) return;
      var item = obj.mainEntity || obj.itemOffered || obj;
      if (!item || Array.isArray(item)) return;
      var attrs = Array.isArray(item.additionalProperty) ? item.additionalProperty.slice(0,40) : [];
      attrs.forEach(function(a) {
        if (!a || typeof a.name !== 'string' || !/^(?:string|number)$/.test(typeof a.value)) return;
        var k = clean(a.name), v = plain(a.value);
        if (/^(dpe|classe energie|classe energetique|classe climat|ges)$/.test(k) && /^[A-G]$/i.test(v)) fields.push(a.name+' : '+v);
        if (/^(surface habitable|surface du terrain|surface terrain|emprise au sol)$/.test(k) &&
          /^\d+(?:[.,]\d+)?(?: ?m[²2])?$/.test(v) && (/m[²2]$/.test(v) || /^(MTK|m2|m²)$/i.test(a.unitCode || a.unitText))) {
          fields.push(a.name+' : '+v.replace(/ ?m[²2]$/,'')+' m²');
        }
      });
      var address = item.address;
      if (address && /^\d{5}$/.test(address.postalCode) && /^[a-zà-ÿ '’-]{2,60}$/i.test(address.addressLocality || '')) {
        fields.push(address.addressLocality+' '+address.postalCode);
      }
    }
    Array.prototype.slice.call(document.querySelectorAll('script[type="application/ld+json"]'),0,8).forEach(function(tag) {
      try {
        if (tag.textContent.length > 200000) return;
        var json = JSON.parse(tag.textContent);
        structured(json);
        if (json && Array.isArray(json['@graph'])) json['@graph'].slice(0,30).forEach(structured);
      } catch (e) { /* La lecture du texte visible reste disponible. */ }
    });
    walk(root);
    var extra = Array.from(new Set(fields)).join('\n');
    if (extra && size + extra.length < 9998) chunks.push('\n'+extra);
    var text = chunks.join('').split('\n').map(plain).filter(Boolean).join('\n');
    send({title:title,text:text,scope:'main',partial:partial || !text,suggestionsIgnorees:ignored});
  } catch (e) {
    send({error:'La structure de cette page n’a pas pu être lue. Copiez seulement le texte du bien.'});
  }
})(); true;`;
}
