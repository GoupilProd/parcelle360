package fr.parcelle360.lecture;

import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.Map;
import javax.imageio.ImageIO;
import org.json.JSONObject;

/** JVM de bureau, JPEG préorientés dans des sous-dossiers par catégorie. */
public class Evaluer {
    static int[] crop(Path path) throws IOException {
        var image = ImageIO.read(path.toFile());
        if (image == null) throw new IOException("Image illisible");
        int side = Math.min(image.getWidth(), image.getHeight());
        int x = (image.getWidth()-side)/2, y = (image.getHeight()-side)/2;
        var square = new BufferedImage(224, 224, BufferedImage.TYPE_INT_RGB);
        var g = square.createGraphics();
        try {
            g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
            g.drawImage(image, 0, 0, 224, 224, x, y, x+side, y+side, null);
        } finally {
            g.dispose();
        }
        return square.getRGB(0, 0, 224, 224, null, 0, 224);
    }

    public static void main(String[] args) throws Exception {
        Map<String,byte[]> cues = new LinkedHashMap<>();
        var data = new JSONObject(Files.readString(Path.of(args[1])));
        for (String key : data.keySet()) cues.put(key, Base64.getDecoder().decode(data.getString(key)));
        try (var files = Files.walk(Path.of(args[2]), 2)) {
            for (Path path : files.filter(Files::isRegularFile).filter(p ->
                    p.toString().matches("(?i).*\\.jpe?g$")).sorted().toList()) {
                String group = path.getParent().getFileName().toString();
                if (!cues.containsKey(group)) throw new IllegalArgumentException("Catégorie inconnue");
                var scores = Scene.scores(args[0], crop(path), cues);
                System.out.println(new JSONObject().put("groupe", group).put("scores", scores));
            }
        }
    }
}
