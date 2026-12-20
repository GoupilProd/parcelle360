package fr.parcelle360.lecture;

import ai.onnxruntime.OnnxTensor;
import ai.onnxruntime.OrtEnvironment;
import ai.onnxruntime.OrtException;
import ai.onnxruntime.OrtSession;
import java.nio.FloatBuffer;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** Détecteur CMP. Même cadrage et suppression des doublons que benchmarks/ouvertures/mesure.py. */
final class Ouvertures {
    static final int SIZE = 384;
    private static final double WINDOW = .45, DOOR = .45;

    static List<Map<String, Double>> detect(byte[] model, int[] pixels, int width, int height) throws OrtException {
        int left = (SIZE-width)/2, top = (SIZE-height)/2;
        float[] input = new float[SIZE*SIZE];
        Arrays.fill(input, -1f/255);
        for (int j=0; j<height; j++) for (int i=0; i<width; i++) {
            int p = pixels[j*width+i];
            int gray = (77*((p>>16)&255)+150*((p>>8)&255)+29*(p&255)+128)>>8;
            input[(top+j)*SIZE+left+i] = gray/127.5f-1;
        }
        OrtEnvironment env = OrtEnvironment.getEnvironment();
        try (OrtSession.SessionOptions options = new OrtSession.SessionOptions()) {
            options.setIntraOpNumThreads(2);
            try (OrtSession net = env.createSession(model,options);
                 OnnxTensor tensor = OnnxTensor.createTensor(env,FloatBuffer.wrap(input),new long[]{1,1,SIZE,SIZE});
                 OrtSession.Result result = net.run(Collections.singletonMap("image",tensor))) {
                return decode(((float[][][][])result.get(0).getValue())[0],width,height,left,top);
            }
        }
    }

    private static final class Box {
        final double l,t,r,b,score;
        final boolean door;
        Box(double x,double y,double w,double h,double score,boolean door) {
            l=Math.max(0,x-w/2); t=Math.max(0,y-h/2);
            r=Math.min(1,x+w/2); b=Math.min(1,y+h/2);
            this.score=score; this.door=door;
        }
        double area() { return (r-l)*(b-t); }
        boolean overlaps(Box a) {
            double inter=Math.max(0,Math.min(r,a.r)-Math.max(l,a.l))*Math.max(0,Math.min(b,a.b)-Math.max(t,a.t));
            return inter>.35*(area()+a.area()-inter+1e-8);
        }
    }

    private static List<Map<String, Double>> decode(float[][][] grid,int width,int height,int left,int top) {
        List<Box> all=new ArrayList<>(), kept=new ArrayList<>();
        for (int j=0;j<SIZE/8;j++) for (int i=0;i<SIZE/8;i++) {
            boolean door=grid[1][j][i]>grid[0][j][i];
            double score=1/(1+Math.exp(-grid[door?1:0][j][i]));
            if (!(score>=.20)) continue;
            double x=((i+.5+grid[2][j][i])*8-left)/width, y=((j+.5+grid[3][j][i])*8-top)/height;
            double w=Math.exp(grid[4][j][i])*24/width, h=Math.exp(grid[5][j][i])*36/height;
            if (x>0 && x<1 && y>0 && y<1 && w>.012 && w<.75 && h>.015 && h<.92)
                all.add(new Box(x,y,w,h,score,door));
        }
        Collections.sort(all,(a,b)->Double.compare(b.score,a.score));
        List<Map<String, Double>> output=new ArrayList<>();
        outer: for (Box box:all) {
            for (Box a:kept) if (a.overlaps(box)) continue outer;
            kept.add(box);
            if (box.score>=(box.door?DOOR:WINDOW)) {
                Map<String,Double> m=new HashMap<>();
                m.put("x",(box.l+box.r)/2); m.put("y",(box.t+box.b)/2);
                m.put("w",box.r-box.l); m.put("h",box.b-box.t);
                m.put("porte",box.door?1d:0d);
                output.add(m);
            }
            if (kept.size()==80) break;
        }
        return output;
    }
}
