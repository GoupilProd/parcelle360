"""Descriptions CLIP des abords, avec alternatives de rejet."""
import json
from pathlib import Path
import sys
import reperes

prompts = {
    'bord_haie': ['a hedge bordering a residential property', 'a dense green trimmed hedge along the road'],
    'bord_cloture': ['a fence along the street', 'a garden fence around a house'],
    'bord_portail': ['a gated entrance to a private driveway', 'a metal entrance gate between pillars'],
    'bord_muret': ['a low boundary wall made of stones', 'a dry stone wall bordering a property'],
    'bord_autre': ['a house facade with windows', 'a building entrance door', 'a street scene with no fence', 'a garden lawn with trees'],
    'sol_gravier': ['a gravel driveway', 'a narrow unpaved gravel road'],
    'sol_allee': ['a paved driveway leading to a garage', 'a driveway in front of a house'],
    'sol_trottoir': ['a raised sidewalk along a street', 'a paved pavement with a curb next to a road'],
    'sol_fosse': ['a roadside drainage ditch', 'a grassy ditch beside a country road'],
    'sol_autre': ['an ordinary asphalt road', 'a parking lot', 'the front of a building', 'a grassy garden'],
    'voie_virage': ['a road bending around a corner', 'a sharp curve in a road'],
    'voie_carrefour': ['a street intersection with roads branching off', 'a road junction with several streets'],
    'voie_ligne': ['a straight road extending into the distance', 'a long straight street'],
    'voie_autre': ['a house', 'a rural landscape', 'a garden path', 'a yard without a road'],
    'veget_bois': ['dense woodland surrounding a house', 'a forest beside the road'],
    'veget_pelouse': ['a lawn in a garden', 'a neatly mowed grass lawn'],
    'veget_autre': ['a paved city street', 'a house', 'an ordinary garden with scattered plants', 'an open countryside field'],
}

if __name__ == '__main__':
    root = Path(sys.argv[1])
    reperes.verify(root)
    reperes.prompts = prompts
    print(json.dumps(reperes.build(root), indent=2))
