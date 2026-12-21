package fr.parcelle360.lecture;

import java.util.List;
import java.util.Map;

/** Tons observés autour des baies, sans supposer que tout le décor est un mur. */
final class Nuance {
    static void annoter(int[] pixels,int w,int h,List<Map<String,Double>> boxes) {
        for (Map<String,Double> b:boxes) {
            if (b.get("porte")!=0) continue;
            double x=b.get("x")*w, y=b.get("y")*h, dx=b.get("w")*w, dy=b.get("h")*h;
            if (dx<8 || dy<10) continue;
            int[] votes=new int[6];
            int total=0;
            for (int j=(int)(y-.8*dy);j<=y+.8*dy;j++) {
                for (int i=(int)(x-.82*dx);i<=x+.82*dx;i++) {
                    if (i<0 || i>=w || j<0 || j>=h) continue;
                    if (Math.abs(j-y)<.59*dy && Math.abs(i-x)<.62*dx) continue;
                    int rgb=pixels[j*w+i], r=rgb>>16&255, g=rgb>>8&255, blue=rgb&255;
                    int light=(r+2*g+blue)/4;
                    total++;
                    if (light<45 || light>242 || g>r+6 || blue>r+10) continue;
                    int tone=r-blue>32 && r-g>29 ? 5 : r-blue>18 ? 4 :
                            light>184 ? 1 : light>114 ? 2 : 3;
                    votes[tone]++;
                }
            }
            if (total>=50) for (int k=1;k<votes.length;k++)
                if (votes[k]>=.55*total) b.put("ton",(double)k);
        }
    }
}
