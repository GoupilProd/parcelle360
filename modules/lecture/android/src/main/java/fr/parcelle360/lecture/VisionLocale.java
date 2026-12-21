package fr.parcelle360.lecture;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Rect;
import android.util.Base64;
import org.json.JSONObject;
import java.io.*;
import java.security.MessageDigest;
import java.util.*;
import javax.net.ssl.HttpsURLConnection;

/** Sérialiser installation, suppression et analyse pour limiter la mémoire et éviter les courses. */
final class VisionLocale {
    private static final String URL_MODEL = "https://huggingface.co/Xenova/clip-vit-base-patch32/resolve/6b7c523703ae26e39be4b03774966f8571c7f523/onnx/vision_model_quantized.onnx";
    private static final long SIZE = 89117001;
    private static final String SHA = "583fd1110a514667812fee7d684952aaf82a99b959760c8d7dca7e0ab9839299";

    private static File model(Context c) {
        return new File(c.getCacheDir(), "parcelle-clip-" + SHA + ".onnx");
    }

    static synchronized boolean present(Context c) {
        return model(c).length() == SIZE;
    }

    static synchronized void remove(Context c) throws IOException {
        File file = model(c);
        if (file.exists() && !file.delete()) throw new IOException();
    }

    static synchronized void install(Context c) throws Exception {
        if (present(c)) return;
        File dest = model(c);
        File tmp = new File(c.getCacheDir(), "parcelle-vision.part");
        MessageDigest sha = MessageDigest.getInstance("SHA-256");
        HttpsURLConnection http = (HttpsURLConnection) java.net.URI.create(URL_MODEL).toURL().openConnection();
        try {
            http.setConnectTimeout(15000);
            http.setReadTimeout(30000);
            http.setUseCaches(false);
            if (http.getResponseCode() != 200) throw new IOException();
            try (InputStream in = http.getInputStream(); OutputStream out = new FileOutputStream(tmp)) {
                byte[] buf = new byte[65536];
                long total = 0;
                for (int n; (n = in.read(buf)) != -1;) {
                    total += n;
                    if (total > SIZE) throw new IOException();
                    sha.update(buf, 0, n);
                    out.write(buf, 0, n);
                }
                if (total != SIZE) throw new IOException();
            }
            StringBuilder hex = new StringBuilder();
            for (byte b : sha.digest()) hex.append(String.format(Locale.ROOT, "%02x", b & 255));
            if (!SHA.equals(hex.toString()) || !tmp.renameTo(dest)) throw new IOException();
        } finally {
            http.disconnect();
            if (tmp.exists()) tmp.delete();
        }
    }

    static synchronized Map<String, Double> analyse(Context c, String jpeg) throws Exception {
        if (!present(c) || jpeg.length() > 4000000) throw new IOException();
        byte[] raw = Base64.decode(jpeg, Base64.NO_WRAP);
        BitmapFactory.Options opts = new BitmapFactory.Options();
        opts.inJustDecodeBounds = true;
        BitmapFactory.decodeByteArray(raw, 0, raw.length, opts);
        if (opts.outWidth < 1 || opts.outHeight < 1 || Math.max(opts.outWidth, opts.outHeight) > 1024)
            throw new IOException();
        opts.inJustDecodeBounds = false;
        Bitmap image = BitmapFactory.decodeByteArray(raw, 0, raw.length, opts);
        if (image == null) throw new IOException();
        int[] pixels = new int[224*224];
        int[] left=new int[224*224], right=new int[224*224], entire=new int[224*224];
        Bitmap square = Bitmap.createBitmap(224, 224, Bitmap.Config.ARGB_8888);
        try {
            int side = Math.min(image.getWidth(), image.getHeight());
            int x = (image.getWidth()-side)/2, y = (image.getHeight()-side)/2;
            new Canvas(square).drawBitmap(image, new Rect(x,y,x+side,y+side),
                    new Rect(0,0,224,224), new Paint(Paint.FILTER_BITMAP_FLAG));
            square.getPixels(pixels, 0, 224, 0, 0, 224, 224);
            new Canvas(square).drawBitmap(image,(Rect)null,new Rect(0,0,224,224),new Paint(Paint.FILTER_BITMAP_FLAG));
            square.getPixels(entire,0,224,0,0,224,224);
            int crop=Math.max(1,Math.min(image.getHeight(),image.getWidth()/2));
            int top=(image.getHeight()-crop)/2;
            for (int i=0;i<2;i++) {
                int start=i*(image.getWidth()-crop);
                new Canvas(square).drawBitmap(image,new Rect(start,top,start+crop,top+crop),
                        new Rect(0,0,224,224),new Paint(Paint.FILTER_BITMAP_FLAG));
                square.getPixels(i==0?left:right,0,224,0,0,224,224);
            }
        } finally {
            image.recycle();
            square.recycle();
        }
        Map<String,byte[]> cues = new LinkedHashMap<>();
        for (String asset:new String[]{"indices-clip.json","details-clip.json","abords-clip.json"})
        try (BufferedReader in = new BufferedReader(
                new InputStreamReader(c.getAssets().open(asset), "UTF-8"))) {
            StringBuilder json = new StringBuilder();
            for (String line; (line = in.readLine()) != null;) json.append(line);
            JSONObject data = new JSONObject(json.toString());
            for (Iterator<String> it = data.keys(); it.hasNext();) {
                String key = it.next();
                cues.put(key, Base64.decode(data.getString(key), Base64.DEFAULT));
            }
        }
        Map<String,Double> scores=Scene.scores(model(c).getAbsolutePath(),pixels,cues,left,right);
        Bassin.mesurer(entire,224,224,scores);
        return scores;
    }
}
