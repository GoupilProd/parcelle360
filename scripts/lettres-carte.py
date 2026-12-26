"""Fabrique les lettres de la carte (format « glyphs » de MapLibre) depuis la police de l'appli.
Usage : python3 scripts/lettres-carte.py   (freetype-py, numpy, scipy)
Résultat : assets/glyphs/SofiaSans-600/*.pbf, copiés dans l'appli par plugins/lettres-carte.js."""
import os, freetype, numpy as np
from scipy.ndimage import distance_transform_edt as edt
ICI=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NOM,TAILLE,MARGE,RAYON,COUPE,FIN='SofiaSans-600',24,3,8,.25,8
# Hauteur de référence attendue par MapLibre (ligne de base fixe) : les chiffres tombent au milieu des repères.
ASCENDANTE=25
face=freetype.Face(f'{ICI}/assets/fonts/SofiaSans_600SemiBold.ttf'); face.set_pixel_sizes(0,TAILLE*FIN)
def varint(n):
    b=b''
    while n>127: b+=bytes([n&127|128]); n>>=7
    return b+bytes([n])
ent=lambda c,n:varint(c<<3)+varint(n)
sig=lambda c,n:ent(c,(n<<1)^(n>>31))
oct_=lambda c,b:varint(c<<3|2)+varint(len(b))+b
ESPACES={0xA0,0x2009,0x202F}
def lettre(cp):
    src=32 if cp in ESPACES else cp
    if not face.get_char_index(src): return None
    face.load_char(chr(src),freetype.FT_LOAD_RENDER|freetype.FT_LOAD_NO_HINTING); g=face.glyph; b=g.bitmap
    av=round(g.linearHoriAdvance/65536/FIN)
    if not b.width: return ent(1,cp)+ent(3,0)+ent(4,0)+sig(5,0)+sig(6,0)+ent(7,av)
    img=np.array(b.buffer,np.uint8).reshape(b.rows,b.pitch)[:,:b.width]>127
    # Cadre calé sur la grille finale, calcul 8 fois plus fin puis lecture au centre de chaque point.
    x0=np.floor(g.bitmap_left/FIN).astype(int); x1=int(np.ceil((g.bitmap_left+b.width)/FIN))
    haut=int(np.ceil(g.bitmap_top/FIN)); bas=int(np.floor((g.bitmap_top-b.rows)/FIN))
    w,h=x1-x0,haut-bas; m=(MARGE+1)*FIN*3
    gr=np.zeros((h*FIN+2*m,w*FIN+2*m),bool); oy,ox=m+haut*FIN-g.bitmap_top,m+g.bitmap_left-x0*FIN
    gr[oy:oy+b.rows,ox:ox+b.width]=img
    d=(edt(~gr)-edt(gr))/FIN
    ys=m-MARGE*FIN+FIN//2+np.arange(h+2*MARGE)*FIN; xs=m-MARGE*FIN+FIN//2+np.arange(w+2*MARGE)*FIN
    v=np.clip(np.round(255-255*(d[np.ix_(ys,xs)]/RAYON+COUPE)),0,255).astype(np.uint8)
    return ent(1,cp)+oct_(2,v.tobytes())+ent(3,w)+ent(4,h)+sig(5,int(x0))+sig(6,haut-ASCENDANTE)+ent(7,av)
dest=f'{ICI}/assets/glyphs/{NOM}'; os.makedirs(dest,exist_ok=True)
for deb in (0,256,8192,8448,8704):
    plage=f'{deb}-{deb+255}'; corps=oct_(1,NOM.encode())+oct_(2,plage.encode()); n=0
    for cp in range(max(32,deb),deb+256):
        l=lettre(cp)
        if l: corps+=oct_(3,l); n+=1
    open(f'{dest}/{plage}.pbf','wb').write(oct_(1,corps)); print(plage,n,'lettres')
