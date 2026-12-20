"""Contrôle exploratoire de façades de l'Ouest. Voir README pour le protocole."""
import argparse
import hashlib
import json
from pathlib import Path
from urllib.request import Request, urlopen
import cv2
import numpy as np
import onnxruntime as rt
from mesure import detect, evaluate
from miroir import stable


def load(row, folder, download):
    path = folder / (str(row['id'])+'.jpg')
    if not path.exists() and download:
        url = row['url']
        if not url.startswith(('https://thumb.wikimedia.org/', 'https://upload.wikimedia.org/')):
            raise ValueError(url)
        request = Request(url, headers={'User-Agent':'Parcelle360/0.1 (https://github.com/GoupilProd/parcelle360)'})
        with urlopen(request, timeout=20) as r:
            raw = r.read(5_000_000)
    else:
        raw = path.read_bytes()
    if hashlib.sha256(raw).hexdigest() != row['sha256']:
        raise ValueError(f'Image différente du relevé initial pour {path}')
    if not path.exists():
        path.write_bytes(raw)
    return cv2.imdecode(np.frombuffer(raw, np.uint8), cv2.IMREAD_GRAYSCALE)


def measure(net, rows, detector):
    pairs = []
    for row, image in rows:
        pred = detector(net, image)
        l,t,r,b = np.array(row['zone'])/340
        x,y = (pred[:,:2]+pred[:,2:4]).T/2
        pred = pred[(l<=x)&(x<=r)&(t<=y)&(y<=b)]
        truth = np.array([[*box,c] for c,k in enumerate(('windows','doors')) for box in row[k]],float)
        truth[:,:4] /= 340
        pairs.append((pred,truth))
    evaluate(pairs,[(.42,.45)] if detector is stable else [.45])


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('models',nargs='+',type=Path)
    parser.add_argument('--folder',type=Path,default=Path('photos'))
    parser.add_argument('--download',action='store_true')
    args = parser.parse_args()
    args.folder.mkdir(exist_ok=True,parents=True)
    data = json.loads(Path(__file__).with_name('ouest.json').read_text())
    rows = [(row,load(row,args.folder,args.download)) for row in data]
    opt = rt.SessionOptions()
    opt.intra_op_num_threads = 2
    for model in args.models:
        print(model)
        net = rt.InferenceSession(str(model),opt,providers=['CPUExecutionProvider'])
        for detector in (detect,stable):
            print(detector.__name__)
            measure(net, rows, detector)
