"""Repères expérimentaux supplémentaires, sur le même vecteur CLIP que la scène."""
import json
from pathlib import Path
import sys
import reperes

details = {
    'teinte_rouge': ['a house with a red roof', 'a pitched orange roof'],
    'teinte_gris': ['a house with a dark grey roof', 'a charcoal grey pitched roof'],
    'teinte_clair': ['a house with a white roof', 'a light colored roof'],
    'teinte_autre': ['a concealed roof', 'a brown roof', 'a landscape without buildings'],
    'detail_cheminee': ['a chimney stack with chimney pots on the roof of a house', 'a masonry chimney rising above a residential roof'],
    'detail_velux': ['a glass skylight window flush with the sloping roof of a house', 'a pitched roof with roof windows'],
    'detail_lucarne': ['a dormer window projecting from a sloping roof', 'a house with dormers on the roof'],
    'detail_autre': ['a plain roof', 'a house seen from the garden', 'a normal window on a wall', 'a television antenna'],
    'mur_pierre': ['a house with exposed natural stone walls', 'a stone masonry facade'],
    'mur_brique': ['a house with exposed brick walls', 'a brick facade'],
    'mur_enduit': ['a house with smooth rendered stucco walls', 'a plastered house facade'],
    'mur_bois': ['a house with wooden siding', 'a timber clad facade'],
    'mur_autre': ['a view with no house facade', 'a glass office building', 'a closeup of a window'],
}

if __name__ == '__main__':
    root = Path(sys.argv[1])
    reperes.verify(root)
    reperes.prompts = details
    print(json.dumps(reperes.build(root), indent=2))
