import test from 'node:test';
import assert from 'node:assert/strict';
import { ATLAS, GRAPHITE, isThemePreference, paletteFor, resolveTheme } from '../src/theme.ts';

function luminance(hex) {
  const values = hex.slice(1).match(/../g).map(s => parseInt(s,16)/255)
    .map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);
  return values[0]*.2126 + values[1]*.7152 + values[2]*.0722;
}
function contrast(a,b) { const [lo,hi]=[luminance(a),luminance(b)].sort((x,y)=>x-y);return (hi+.05)/(lo+.05); }

test('préférences explicites, système et stockage invalide',()=>{
  assert.equal(resolveTheme('system','dark'),'dark');
  assert.equal(resolveTheme('system','light'),'light');
  assert.equal(resolveTheme('system',null),'light');
  assert.equal(resolveTheme('light','dark'),'light');
  assert.equal(resolveTheme('dark','light'),'dark');
  assert.equal(paletteFor('dark'),GRAPHITE);
  assert.equal(paletteFor('light'),ATLAS);
  for(const s of [null,undefined,'night',''])assert.equal(isThemePreference(s),false);
  for(const s of ['light','dark','system'])assert.equal(isThemePreference(s),true);
});

test('Atlas et Graphite partagent les mêmes tokens et leurs textes courants respectent un contraste de 4,5:1',()=>{
  assert.deepEqual(Object.keys(ATLAS).sort(),Object.keys(GRAPHITE).sort());
  for(const [name,p] of [['Atlas',ATLAS],['Graphite',GRAPHITE]]) {
    for(const [fg,bg] of [['text','surface'],['text','bg'],['textMuted','surface'],['textMuted','surfaceAlt'],['textMuted','bg'],['textSoft','accentSoft'],['primary','surface'],['primary','accentSoft'],['onPrimary','primary'],['onHero','hero'],['heroMuted','hero'],['warn','warnSoft'],['danger','dangerSoft'],['greenDark','greenSoft']]) {
      assert.ok(contrast(p[fg],p[bg])>=4.5,`${name} ${fg}/${bg} contraste ${contrast(p[fg],p[bg]).toFixed(2)}`);
    }
  }
});
