// Visionneuse officielle Maps Embed (mode streetview). Pas de récupération,
// stockage, proxy ou analyse des images Google. Désactivée sans configuration.
const HEADERS = {
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow',
  'X-Content-Type-Options': 'nosniff',
};
const escapeAttr = value => String(value).replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));

function embedEnabled(env) {
  return env.GOOGLE_STREETVIEW_ENABLED === 'true' &&
    typeof env.GOOGLE_MAPS_EMBED_KEY === 'string' &&
    /^[A-Za-z0-9_-]{20,100}$/.test(env.GOOGLE_MAPS_EMBED_KEY);
}

export function streetViewRoute(request, env) {
  const url = new URL(request.url);
  if (request.method !== 'GET') return new Response('Méthode non autorisée', { status: 405, headers: { ...HEADERS, Allow: 'GET' } });
  if (url.pathname === '/v1/street-view/config') {
    return Response.json({ enabled: embedEnabled(env) }, {
      headers: { ...HEADERS, 'Access-Control-Allow-Origin': '*' },
    });
  }
  if (!embedEnabled(env)) return new Response('Visionneuse non activée', { status: 503, headers: HEADERS });

  const lat = Number(url.searchParams.get('lat'));
  const lon = Number(url.searchParams.get('lon'));
  if (!url.searchParams.get('lat')?.trim() || !url.searchParams.get('lon')?.trim() ||
      !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) >= 90 || Math.abs(lon) > 180) {
    return new Response('Coordonnées invalides', { status: 400, headers: HEADERS });
  }
  const embed = new URL('https://www.google.com/maps/embed/v1/streetview');
  embed.searchParams.set('key', env.GOOGLE_MAPS_EMBED_KEY);
  embed.searchParams.set('location', lat.toFixed(6) + ',' + lon.toFixed(6));
  embed.searchParams.set('radius', '50');
  // Pas d'orientation vers une façade ni de comparaison automatique.
  const body = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Google Street View</title><style>html,body{width:100%;height:100%;margin:0;background:#e8e8e8}iframe{display:block;width:100%;height:100%;min-width:200px;min-height:200px;border:0}</style></head><body><iframe title="Panorama Google Street View" src="${escapeAttr(embed.href)}" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe></body></html>`;
  return new Response(body, {
    headers: {
      ...HEADERS,
      'Content-Type': 'text/html; charset=utf-8',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; frame-src https://www.google.com; base-uri 'none'; form-action 'none'",
      'Permissions-Policy': 'geolocation=(), camera=(), microphone=()',
    },
  });
}
