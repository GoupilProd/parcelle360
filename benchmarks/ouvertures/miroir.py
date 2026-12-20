"""Tester la stabilité des fenêtres sur le reflet horizontal de la même image."""
import cv2
import numpy as np
from mesure import detect, iou


def associer(original, reflet):
    # Les coordonnées sont rapportées à la photo avant ajout des marges.
    candidats = reflet.copy()
    candidats[:,[0,2]] = 1 - candidats[:,[2,0]]
    resultat = []
    for box in original:
        if box[4] == 1:
            resultat.append(box)
            continue
        overlap = iou(box, candidats)
        if len(overlap) and overlap.max() > .35:
            idx = overlap.argmax()
            if candidats[idx,4] == 0:
                paire = (box+candidats[idx])*.5
                if paire[5] >= .42:
                    resultat.append(paire)
                candidats = np.delete(candidats, idx, axis=0)
                continue
        if box[5] >= .51:
            resultat.append(box)
    return np.array(resultat).reshape(-1,6)


def stable(net, image):
    return associer(detect(net,image), detect(net,cv2.flip(image,1)))
