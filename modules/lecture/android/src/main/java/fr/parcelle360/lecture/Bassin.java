package fr.parcelle360.lecture;

import java.util.Map;

/** Indice de cadrage sur le champ complet, si CLIP suggère déjà une piscine. */
final class Bassin {
    static void mesurer(int[] pixels,int w,int h,Map<String,Double> scores) {
        if (scores.getOrDefault("piscine",0d)<.28 || w<40 || h<40) return;
        boolean[] blue=new boolean[w*h];
        for (int i=0;i<blue.length;i++) {
            int p=pixels[i],r=(p>>16)&255,g=(p>>8)&255,b=p&255;
            blue[i]=b>=120 && g>=105 && b-r>=55 && g-r>=28 && g<=b+25 && b-g<=84;
        }
        int[] queue=new int[w*h];
        int max=0,second=0;
        double centre=0;
        for (int start=0;start<blue.length;start++) {
            if (!blue[start]) continue;
            int n=1,lo=w,hi=-1,top=h,bottom=-1;
            double sx=0;
            queue[0]=start;
            blue[start]=false;
            for (int j=0;j<n;j++) {
                int k=queue[j], x=k%w, y=k/w;
                lo=Math.min(lo,x); hi=Math.max(hi,x);
                top=Math.min(top,y); bottom=Math.max(bottom,y);
                sx+=x+.5;
                if (x>0 && blue[k-1]) { blue[k-1]=false; queue[n++]=k-1; }
                if (x<w-1 && blue[k+1]) { blue[k+1]=false; queue[n++]=k+1; }
                if (y>0 && blue[k-w]) { blue[k-w]=false; queue[n++]=k-w; }
                if (y<h-1 && blue[k+w]) { blue[k+w]=false; queue[n++]=k+w; }
            }
            if (n<w*h*.035 || n>w*h*.50 || top<h*.08 || bottom>=h-1 || lo==0 || hi==w-1) continue;
            if (n<.38*(hi-lo+1)*(bottom-top+1)) continue;
            if (n>max) { second=max; max=n; centre=sx/(n*w); }
            else second=Math.max(second,n);
        }
        if (max>2*second) scores.put("bassin_x",centre);
    }
}
