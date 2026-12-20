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
