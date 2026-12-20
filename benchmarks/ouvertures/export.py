"""Export ONNX avec poids signés à 8 bits et décompression locale en float."""
import base64
import sys
import numpy as np
import torch
import onnx
from onnx import numpy_helper as nh, helper
from pathlib import Path
from train import model, SIZE

net=model()
net.load_state_dict(torch.load(sys.argv[1],map_location='cpu',weights_only=True))
net.eval()
torch.onnx.export(net,torch.zeros(1,1,SIZE,SIZE),'float.onnx',opset_version=17,
                  input_names=['image'],output_names=['grille'])
proto=onnx.load('float.onnx')
for item in list(proto.graph.initializer):
    w=nh.to_array(item)
    if w.ndim!=4:
        continue
    name=item.name
    scale=np.maximum(np.max(abs(w),axis=(1,2,3))/127,1e-8).astype('float32')
    q=np.rint(w/scale[:,None,None,None]).clip(-127,127).astype(np.int8)
    proto.graph.initializer.remove(item)
    for suffix,data in [('_q',q),('_s',scale),('_z',np.zeros_like(scale,dtype=np.int8))]:
        proto.graph.initializer.append(nh.from_array(data,name+suffix))
    proto.graph.node.insert(0,helper.make_node('DequantizeLinear',[name+'_q',name+'_s',name+'_z'],[name],axis=0))
onnx.checker.check_model(proto)
onnx.save(proto,'facade.onnx')
Path('facade.b64').write_bytes(base64.encodebytes(Path('facade.onnx').read_bytes()))
