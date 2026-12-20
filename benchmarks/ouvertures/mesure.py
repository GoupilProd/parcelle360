"""Mesure par ouverture avec appariement un-à-un, IoU au moins 0,5."""
import sys
import numpy as np
import cv2
import onnxruntime as rt
from train import images, SIZE, STRIDE


def iou(a,b):
    if not len(b):
        return np.zeros(0)
    z=np.maximum(0,np.minimum(b[:,2:4],a[2:4])-np.maximum(b[:,:2],a[:2]))
    area=z[:,0]*z[:,1]
    return area/((a[2]-a[0])*(a[3]-a[1])+(b[:,2]-b[:,0])*(b[:,3]-b[:,1])-area+1e-8)


def detect(net,gray):
    h,w=gray.shape
    scale=SIZE/max(h,w)
    a,b=round(w*scale),round(h*scale)
    x,y=(SIZE-a)//2,(SIZE-b)//2
    raw=np.full((SIZE,SIZE),127,np.float32)
    raw[y:y+b,x:x+a]=cv2.resize(gray,(a,b))
    out=net.run(None,{'image':((raw-127.5)/127.5)[None,None]})[0][0]
    scores=1/(1+np.exp(-out[:2]))
    boxes=[]
    for j,i in zip(*np.where(scores.max(axis=0)>=.20)):
        c=scores[:,j,i].argmax()
        ox,oy,lx,ly=out[2:,j,i]
        cx,cy=((i+.5+ox)*STRIDE-x)/a,((j+.5+oy)*STRIDE-y)/b
        width,height=np.exp(lx)*24/a,np.exp(ly)*36/b
        if not (0<cx<1 and 0<cy<1 and .012<width<.75 and .015<height<.92):
            continue
        boxes.append([max(0,cx-width/2),max(0,cy-height/2),min(1,cx+width/2),min(1,cy+height/2),int(c),scores[c,j,i]])
    result=[]
    for box in sorted(boxes,key=lambda r:-r[-1]):
        if not np.any(iou(box,np.array(result))>.35):
            result.append(box)
        if len(result)==80:
            break
    return np.asarray(result).reshape(-1,6)


def evaluate(rows,thresholds):
    for c in (0,1):
        for threshold in thresholds:
            if isinstance(threshold,tuple):
                threshold = threshold[c]
            tp=fp=fn=exact=0
            for boxes,truth in rows:
                targets=truth[truth[:,4]==c]
                local=0
                for box in boxes[(boxes[:,4]==c)&(boxes[:,5]>=threshold)]:
                    overlap=iou(box,targets)
                    if len(targets) and overlap.max()>=.5:
                        tp+=1
                        targets=np.delete(targets,overlap.argmax(),axis=0)
                    else:
                        fp+=1
                        local+=1
                fn+=len(targets)
                exact+=int(not local and not len(targets))
            print(c,threshold,'TP FP FN',tp,fp,fn,'P R',round(tp/max(1,tp+fp),3),round(tp/max(1,tp+fn),3),'exact',exact,flush=True)


if __name__=='__main__':
    opt=rt.SessionOptions()
    opt.intra_op_num_threads=2
    net=rt.InferenceSession('facade.onnx',opt,providers=['CPUExecutionProvider'])
    test=sys.argv[1]=='test'
    detector = detect
    miroir = '--miroir' in sys.argv
    if miroir:
        from miroir import stable
        detector = stable
    rows=[(detector(net,im),truth) for i,(_,im,truth) in enumerate(images('extended' if test else 'base')) if test or i%7==0]
    print('images',len(rows))
    evaluate(rows,[(.42,.45)] if miroir else list(map(float,sys.argv[2:])) or [.3,.4,.45,.5,.55,.6,.65,.7])
