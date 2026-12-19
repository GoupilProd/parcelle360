import test from 'node:test';
import assert from 'node:assert/strict';
import { choisirPhotoRue, googleStreetViewUrl, panoramaxViewerUrl, streetBounds, positionValide } from '../src/geo/streetView.ts';

test('Maps URLs: ordre latitude/longitude, panorama et aucune clé ou orientation', () => {
  const url = new URL(googleStreetViewUrl([-1.67,48.11]));
  assert.equal(url.hostname,'www.google.com');
  assert.equal(url.searchParams.get('api'),'1');
  assert.equal(url.searchParams.get('map_action'),'pano');
  assert.equal(url.searchParams.get('viewpoint'),'48.110000,-1.670000');
  assert.equal(url.searchParams.has('key'),false);
  assert.equal(url.searchParams.has('heading'),false);
  assert.equal(googleStreetViewUrl([NaN,48]),null);
  assert.equal(googleStreetViewUrl([0,91]),null);
});

test('URL actuelle de la visionneuse Panoramax, identification encodée', () => {
  const u=new URL(panoramaxViewerUrl('id&autre=1'));
  assert.equal(u.searchParams.get('pic'),'id&autre=1');
  assert.equal(u.searchParams.get('focus'),'pic');
  assert.equal(u.searchParams.has('autre'),false);
});

test('bbox locale correcte en France métropolitaine et ultramarine', () => {
  for (const point of [[-1.67,48.11],[55.45,-20.88]]) {
    assert.equal(positionValide(point),true);
    const [w,s,e,n]=streetBounds(point).split(',').map(Number);
    assert.ok(w<point[0]&&e>point[0]&&s<point[1]&&n>point[1]);
  }
});

const feature=(id, coordinates, href='https://images.example.org/thumb.jpg')=>({
  id, geometry:{type:'Point',coordinates},assets:{thumb:{href}},
  properties:{datetime:'2025-06-02T10:00:00Z', license:'CC-BY-SA-4.0'},
  providers:[{name:'Contributeur',roles:['producer']}]
});
test('photo proche seulement, métadonnées et distance réelles : aucun ciblage de façade', () => {
  const p=[-1.67,48.11];
  const photo=choisirPhotoRue([
    feature('trop-loin',[-1.67,48.12]),
    feature('invalide',[-1.67,48.11],'javascript:alert(1)'),
    feature('proche',[-1.67,48.1103]),
    feature('plus-proche',[-1.67,48.1101]),
  ],p);
  assert.equal(photo?.id,'plus-proche');
  assert.equal(photo?.date,'2025-06-02');
  assert.equal(photo?.auteur,'Contributeur');
  assert.equal(photo?.licence,'CC-BY-SA-4.0');
  assert.equal(photo?.distance,11);
});

test('aucune couverture ou données invalides: résultat vide sans photo inventée', () => {
  assert.equal(choisirPhotoRue([],[-1.67,48.11]),null);
  assert.equal(choisirPhotoRue([null,{},feature('loin',[-1.67,48.15])],[-1.67,48.11]),null);
  assert.equal(choisirPhotoRue(null,[-1.67,48.11]),null);
});

test('liens Mapillary et KartaView centrés sur le point confirmé, sans clé', async () => {
  const {mapillaryMapUrl,kartaViewMapUrl} = await import('../src/geo/streetView.ts');
  for (const p of [[-1.67,48.11],[55.45,-20.88]]) {
    const m = new URL(mapillaryMapUrl(p));
    assert.equal(m.hostname,'www.mapillary.com');
    assert.equal(m.searchParams.get('lat'),p[1].toFixed(6));
    assert.equal(m.searchParams.get('lng'),p[0].toFixed(6));
    assert.equal(m.searchParams.has('key'),false);
    const k = new URL(kartaViewMapUrl(p));
    assert.equal(k.hostname,'kartaview.org');
    assert.equal(k.pathname,`/map/@${p[1].toFixed(6)},${p[0].toFixed(6)},17z`);
    assert.equal(k.search,'');
  }
  for (const p of [[NaN,48],[0,91],[181,0]]) {
    assert.equal(mapillaryMapUrl(p),null);
    assert.equal(kartaViewMapUrl(p),null);
  }
});

test('aperçu Google officiel : coordonnées valides et HTTPS uniquement', async () => {
  const { googlePreviewUrl } = await import('../src/geo/streetView.ts');
  const u = new URL(googlePreviewUrl('https://api.example.org', [-1.67,48.11]));
  assert.equal(u.pathname, '/v1/street-view');
  assert.equal(u.searchParams.get('lat'), '48.110000');
  assert.equal(u.searchParams.get('lon'), '-1.670000');
  assert.equal(u.searchParams.has('key'), false);
  assert.equal(googlePreviewUrl('http://api.example.org', [-1.67,48.11]), null);
  assert.equal(googlePreviewUrl('https://api.example.org', [-1.67,90]), null);
});

test('Maps Embed : désactivé sans les deux réglages, aucun secret dans la config publique', async () => {
  const { streetViewRoute } = await import('../server/src/streetview.js');
  const config = new Request('https://api.example.org/v1/street-view/config');
  const page = new Request('https://api.example.org/v1/street-view?lat=48&lon=-1');
  for (const env of [{}, { GOOGLE_STREETVIEW_ENABLED: 'true' }, { GOOGLE_MAPS_EMBED_KEY: 'test_only_fake_key_not_valid' }]) {
    assert.deepEqual(await streetViewRoute(config, env).json(), { enabled: false });
    assert.equal(streetViewRoute(page, env).status, 503);
  }
  const enabled = { GOOGLE_STREETVIEW_ENABLED: 'true', GOOGLE_MAPS_EMBED_KEY: 'test_only_fake_key_not_valid' };
  const response = streetViewRoute(config, enabled);
  assert.deepEqual(await response.json(), { enabled: true });
  assert.equal(response.headers.get('cache-control'), 'no-store');
});

test('Maps Embed : iframe Google seul, pas de requête image hors API ni orientation', async () => {
  const { streetViewRoute } = await import('../server/src/streetview.js');
  const env = { GOOGLE_STREETVIEW_ENABLED: 'true', GOOGLE_MAPS_EMBED_KEY: 'test_only_fake_key_not_valid' };
  const r = streetViewRoute(new Request('https://api.example.org/v1/street-view?lat=48.11&lon=-1.67'), env);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('cache-control'),'no-store');
  assert.match(r.headers.get('content-security-policy'), /frame-src https:\/\/www\.google\.com/);
  const html = await r.text();
  const url = new URL(html.match(/<iframe[^>]+src="([^"]+)"/)[1].replaceAll('&amp;', '&'));
  assert.equal(url.host,'www.google.com');
  assert.equal(url.pathname,'/maps/embed/v1/streetview');
  assert.equal(url.searchParams.get('location'),'48.110000,-1.670000');
  assert.equal(url.searchParams.get('radius'),'50');
  assert.equal(url.searchParams.has('heading'),false);
  assert.match(html,/referrerpolicy="strict-origin-when-cross-origin"/);
  assert.doesNotMatch(html,/<script|<img/);
  for (const query of ['lat=&lon=1','lat=90&lon=2','lat=2&lon=NaN','lat=2&lon=181','lat=2%22&lon=1']) {
    assert.equal(streetViewRoute(new Request('https://api.example.org/v1/street-view?'+query),env).status,400);
  }
  assert.equal(streetViewRoute(new Request('https://api.example.org/v1/street-view',{method:'POST'}),env).status,405);
});
