"""Repères de scène pour CLIP B/32. L'ordre des lignes est le même sur Android."""
import base64, hashlib, json
from pathlib import Path
import numpy as np
import onnxruntime as rt
import sys

prompts = {
    'piscine': ['an outdoor swimming pool', 'a backyard swimming pool filled with blue water'],
    'garage': ['the outside of a garage with garage doors', 'a garage door for cars at a house'],
    'annexe': ['a small detached garden shed', 'a wooden storage shed in a backyard'],
    'maison': ['the exterior of a residential house', 'the facade of a home with a roof and windows'],
    'abri': ['an open sided carport with a roof on posts', 'a car shelter open on the sides'],
    'panneaux': ['photovoltaic solar panels', 'solar panels on a rooftop'],
    'balcon': ['a balcony with a railing on a building', 'a residential balcony'],
    'eau': ['a natural pond in a garden', 'a lake or river with water and trees'],
    'jardin': ['a garden with grass and trees', 'a landscaped garden with flowers'],
    'interieur': ['the inside of a room in a house', 'an indoor kitchen or living room'],
    'toit_tuile': ['a house roof made of overlapping terracotta roof tiles', 'a closeup of a red clay tiled roof'],
    'toit_ardoise': ['a pitched roof covered in natural dark grey slate tiles', 'a closeup of overlapping blue grey slate roofing shingles'],
    'toit_metal': ['a metal roof with standing seams', 'a house with a corrugated sheet metal roof'],
    'toit_chaume': ['a thatched roof made of straw', 'a cottage with a thatched roof'],
    'toit_autre': ['a roof covered with asphalt shingles', 'a moss covered green roof', 'an unrelated picture without a visible roof'],
    'pan_deux': ['a house with a simple gable roof with two slopes and triangular gable ends', 'a gabled house roof'],
    'pan_quatre': ['a house with a hipped roof sloping on all four sides', 'a hip roof with four slopes'],
    'pan_plan': ['a house with a flat roof and parapet walls', 'a flat rooftop terrace'],
    'pan_mansarde': ['a classic French mansard roof with dormers', 'a building with a steep mansard roof'],
    'pan_autre': ['a close up of a detail', 'a view with no roof', 'a complicated roof with many shapes'],
    'autre': ['a street with cars', 'a landscape outdoors', 'a city street', 'an unrelated object'],
}


def session(path):
    options = rt.SessionOptions()
    options.intra_op_num_threads = 2
    return rt.InferenceSession(str(path), options, providers=['CPUExecutionProvider'])


def unit(x):
    return x / np.linalg.norm(x)


def build(root):
    from tokenizers import Tokenizer
    tok = Tokenizer.from_file(str(root / 'tokenizer.json'))
    model = session(root / 'text_model_quantized.onnx')
    data = {}
    for key, descriptions in prompts.items():
        vectors = []
        for desc in descriptions:
            ids = tok.encode('a photo of ' + desc + '.').ids
            vectors.append(unit(model.run(None, {'input_ids': np.array([ids], np.int64)})[0][0]))
        v = unit(np.mean(vectors, axis=0))
        data[key] = base64.b64encode(np.rint(v * (127 / np.max(abs(v)))).astype('int8')).decode()
    return data


def verify(root):
    for name, digest in [
        ('tokenizer.json', 'f7f3b7af117d467b58374797691a6438d3e6b9e9cef800dfd5dced7f697a90cd'),
        ('text_model_quantized.onnx', '73baab855d406190da9faa498cfedf65f15cf309f4cc7385b7b032e6d08e5c3a'),
    ]:
        if hashlib.sha256((root / name).read_bytes()).hexdigest() != digest:
            raise ValueError('Version inattendue de ' + name)


if __name__ == '__main__':
    root = Path(sys.argv[1])
    verify(root)
    data = build(root)
    print(json.dumps(data, indent=2))
