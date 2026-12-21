package fr.parcelle360.lecture;

import ai.onnxruntime.OnnxTensor;
import ai.onnxruntime.OrtEnvironment;
import ai.onnxruntime.OrtSession;
import java.nio.FloatBuffer;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;

/** Cadrage central et deux vues latérales conditionnelles. Aucun vecteur d'image ne quitte la session. */
final class Scene {
    private static final float[] MEAN = {0.48145466f, 0.4578275f, 0.40821073f};
    private static final float[] STD = {0.26862954f, 0.26130258f, 0.27577711f};

    static Map<String, Double> scores(String path, int[] pixels, Map<String, byte[]> cues)
            throws Exception {
        return scores(path,pixels,cues,null,null);
    }

    static Map<String, Double> scores(String path, int[] pixels, Map<String, byte[]> cues,
                                       int[] left,int[] right) throws Exception {
        OrtEnvironment env = OrtEnvironment.getEnvironment();
        try (OrtSession.SessionOptions options = new OrtSession.SessionOptions()) {
            options.setIntraOpNumThreads(2);
            options.setOptimizationLevel(OrtSession.SessionOptions.OptLevel.BASIC_OPT);
            try (OrtSession model = env.createSession(path, options)) {
                Map<String,Double> result = evaluate(env,model,pixels,cues);
                if (left==null || right==null) return result;
                String[] targets={"garage","abri","piscine","annexe"};
                boolean spatial=false;
                for (String key:targets) if (result.getOrDefault(key,0d)>=.28) spatial=true;
                if (spatial) {
                    Map<String,Double> l=evaluate(env,model,left,cues), r=evaluate(env,model,right,cues);
                    for (String key:targets) if (result.containsKey(key)) {
                        result.put("gauche_"+key,l.get(key));
                        result.put("droite_"+key,r.get(key));
                    }
                }
                return result;
            }
        }
    }

    private static Map<String, Double> evaluate(OrtEnvironment env,OrtSession model,int[] pixels,
                                                 Map<String,byte[]> cues) throws Exception {
        int n = 224 * 224;
        if (pixels.length != n) throw new IllegalArgumentException();
        float[] input = new float[3 * n];
        for (int c = 0; c < 3; c++) {
            for (int i = 0; i < n; i++) {
                int channel = (pixels[i] >> (16 - 8*c)) & 255;
                input[c*n+i] = (channel / 255f - MEAN[c]) / STD[c];
            }
        }
        try (OnnxTensor tensor = OnnxTensor.createTensor(env, FloatBuffer.wrap(input),
                     new long[] {1, 3, 224, 224});
             OrtSession.Result result = model.run(Collections.singletonMap("pixel_values", tensor))) {
            float[] vector = ((float[][]) result.get(0).getValue())[0];
            if (vector.length != 512) throw new IllegalArgumentException();
            Map<String, Double> scores = new LinkedHashMap<>();
            for (Map.Entry<String, byte[]> entry : cues.entrySet()) {
                byte[] ref = entry.getValue();
                if (ref.length != vector.length) throw new IllegalArgumentException();
                double dot = 0, aa = 0, bb = 0;
                for (int j = 0; j < ref.length; j++) {
                    dot += vector[j] * ref[j];
                    aa += vector[j] * vector[j];
                    bb += ref[j] * ref[j];
                }
                double value = dot / Math.sqrt(aa * bb);
                if (!Double.isFinite(value)) throw new IllegalArgumentException();
                scores.put(entry.getKey(), value);
            }
            return scores;
        }
    }
}
