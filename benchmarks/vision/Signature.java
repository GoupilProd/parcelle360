package fr.parcelle360.lecture;

import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.Map;
import javax.imageio.ImageIO;
import org.json.JSONObject;

/** Contrôle sur ordinateur du calcul local. Arguments modèle, répertoire assets, puis photos. */
public class Signature {
    static int[] crop(BufferedImage image, int x, int y, int w, int h, int width, int height) {
        var b = new BufferedImage(width,height,BufferedImage.TYPE_INT_RGB);
        var g = b.createGraphics();
        try {
            g.setRenderingHint(RenderingHints.KEY_INTERPOLATION,RenderingHints.VALUE_INTERPOLATION_BILINEAR);
            g.drawImage(image,0,0,width,height,x,y,x+w,y+h,null);
        } finally { g.dispose(); }
        return b.getRGB(0,0,width,height,null,0,width);
    }

    public static void main(String[] args) throws Exception {
        Map<String,byte[]> cues = new LinkedHashMap<>();
        var assets = Path.of(args[1]);
        for (String file:new String[]{"indices-clip.json","details-clip.json","abords-clip.json"}) {
            var data = new JSONObject(Files.readString(assets.resolve(file)));
            for (String key:data.keySet()) cues.put(key,Base64.getDecoder().decode(data.getString(key)));
        }
        byte[] model=Base64.getMimeDecoder().decode(Files.readAllBytes(assets.resolve("facade.b64")));
        for (int i=2;i<args.length;i++) {
            var im=ImageIO.read(Path.of(args[i]).toFile());
            int w=im.getWidth(), h=im.getHeight(), side=Math.min(w,h), c=Math.max(1,Math.min(w/2,h));
            var scores=Scene.scores(args[0],crop(im,(w-side)/2,(h-side)/2,side,side,224,224),cues,
                    crop(im,0,(h-c)/2,c,c,224,224),crop(im,w-c,(h-c)/2,c,c,224,224));
            Bassin.mesurer(crop(im,0,0,w,h,224,224),224,224,scores);
            double scale=384./Math.max(w,h);
            int a=(int)Math.round(w*scale),b=(int)Math.round(h*scale);
            int[] pixels=crop(im,0,0,w,h,a,b);
            var boxes=Ouvertures.detect(model,pixels,a,b);
            Nuance.annoter(pixels,a,b,boxes);
            System.out.println(new JSONObject().put("scores",scores).put("boxes",boxes));
        }
    }
}
