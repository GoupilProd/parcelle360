"""Détecteur local pour les façades CMP. Sources et protocole dans la notice."""
import random
import sys
import time
import zipfile
import xml.etree.ElementTree as ET
import cv2
import numpy as np
import torch
from torch import nn
import torch.nn.functional as F

torch.set_num_threads(4)
cv2.setNumThreads(1)
SIZE = 384
STRIDE = 8
CROP = 160


def images(which):
    with zipfile.ZipFile(which + '.zip') as z:
        for path in sorted(z.namelist()):
            if not path.endswith('.jpg'):
                continue
            name = path[:-4]
            root = ET.fromstring(b'<root>' + z.read(name + '.xml') + b'</root>')
            labels = []
            for obj in root:
                label = obj.findtext('labelname').strip()
                if label not in ('window', 'door'):
                    continue
                y, x = [[float(v.text) for v in obj.findall('points/' + k)] for k in ('x', 'y')]
                if max(x) > min(x) and max(y) > min(y):
                    labels.append((min(x), min(y), max(x), max(y), int(label == 'door')))
            gray = cv2.imdecode(np.frombuffer(z.read(path), np.uint8), cv2.IMREAD_GRAYSCALE)
            yield name, gray, np.array(labels, np.float32).reshape(-1,5)


def model():
    net = []
    channels = 1
    for width, step in [(12,2),(16,2),(20,1),(24,2),(32,1),(32,1),(32,1),(24,1)]:
        net += [nn.Conv2d(channels,width,3,step,1,bias=False), nn.BatchNorm2d(width), nn.ReLU()]
        channels = width
    net += [nn.Conv2d(channels,6,1)]
    net[-1].bias.data[:2].fill_(-3)
    return nn.Sequential(*net)


def sample(row, oblique=False):
    _, gray, boxes = row
    h,w = gray.shape
    scale = random.uniform(.75,1.45) * SIZE / max(h,w)
    a,b = w*scale,h*scale*random.uniform(.9,1.12)
    dx,dy = random.uniform(min(0,CROP-a)-10,10),random.uniform(min(0,CROP-b)-10,10)
    if random.random() < .32 and (boxes[:,4]==1).any():
        x1,y1,x2,y2,_ = random.choice(boxes[boxes[:,4]==1])
        dx = random.uniform(.18,.82)*CROP-(x1+x2)*.5*a
        dy = random.uniform(.4,.96)*CROP-(y1+y2)*.5*b
    if random.random()<.5:
        dx,a = CROP-dx,-a
    # Inclinaison et compression horizontale autour du centre du recadrage.
    sx, sy, k = 0., 0., 1.
    if oblique and random.random()<.7:
        sx, sy = random.uniform(-.085,.085), random.uniform(-.19,.19)
        k = random.uniform(.64,1.)
    mid = CROP/2
    tx = mid + k*(dx-mid) + sx*(dy-mid)
    ty = dy + sy*(dx-mid)
    matrix = np.array([[k*a/w,sx*b/h,tx],[sy*a/w,b/h,ty]],np.float32)
    img = cv2.warpAffine(gray,matrix,(CROP,CROP),borderValue=127)
    if random.random()<.22:
        img = cv2.GaussianBlur(img,(3,3),.95)
    if oblique and random.random()<.25:
        x0,y0 = random.randrange(CROP),random.randrange(CROP)
        img[y0:y0+random.randint(10,55),x0:x0+random.randint(3,14)] = random.randint(35,210)
    img = (img.astype(np.float32)-127.5)/127.5 * random.uniform(.72,1.2) + random.uniform(-.2,.2)
    grid = CROP//STRIDE
    target = np.zeros((6,grid,grid),np.float32)
    l,t,r,d,c=boxes.T
    u,v=(l+r)*.5*a,(t+d)*.5*b
    x=(k*u+sx*v+tx)/STRIDE
    y=(sy*u+v+ty)/STRIDE
    bw,bh=(r-l)*abs(a),(d-t)*b
    bw,bh=k*bw+abs(sx)*bh,bh+abs(sy)*bw
    mask=(x>=0)&(x<grid)&(y>=0)&(y<grid)&(bw>=5)&(bh>=7)
    i,j=x[mask].astype(int),y[mask].astype(int)
    target[c[mask].astype(int),j,i]=1
    target[2:,j,i]=np.stack([x[mask]-i-.5,y[mask]-j-.5,np.log(bw[mask]/24),np.log(bh[mask]/36)])
    return img[None],target


def train(initial=None):
    torch.manual_seed(31)
    random.seed(31)
    data = [row for i,row in enumerate(images('base')) if i%7]
    print('train',len(data),sum(len(b) for _,_,b in data),flush=True)
    net = model().to(memory_format=torch.channels_last)
    if initial:
        net.load_state_dict(torch.load(initial,map_location='cpu',weights_only=True))
    opt = torch.optim.AdamW(net.parameters(),lr=.003)
    steps = 1600 if initial else 2800
    schedule = torch.optim.lr_scheduler.OneCycleLR(opt,.0008 if initial else .003,total_steps=steps,pct_start=.08)
    start = time.time()
    for step in range(1,steps+1):
        inputs, truth = [torch.from_numpy(np.stack(arr)) for arr in zip(*(sample(random.choice(data),initial is not None) for _ in range(16)))]
        out=net(inputs.contiguous(memory_format=torch.channels_last))
        logits, targets=out[:,:2],truth[:,:2]
        loss=F.binary_cross_entropy_with_logits(logits,targets,reduction='none')*(logits.sigmoid()-targets).square()
        count=targets.sum().clamp(min=1)
        classification=(loss[:,0].sum()+1.6*loss[:,1].sum())/count
        reg=F.smooth_l1_loss(out[:,2:],truth[:,2:],reduction='none',beta=.18)
        regression=(reg*targets.sum(1,keepdim=True)).sum()/count
        total=classification+regression
        opt.zero_grad()
        total.backward()
        opt.step()
        schedule.step()
        if step in (10,50) or step%200==0:
            print(step,round(time.time()-start,1),round(classification.item(),3),round(regression.item(),3),flush=True)
            torch.save(net.state_dict(),'step'+str(step)+'.bin')


if __name__ == '__main__':
    train(*sys.argv[1:])
