// Four scanned material fields share the atlas. Reflect coordinates before
// mapping into the swatch to keep the knitted ribs and grain continuous.
uniform sampler2D woolMap;
vec3 fabric(vec2 p,vec2 swatch){
 vec2 st=1.-abs(mod(p,2.)-1.);
 return textureGrad(woolMap,swatch*.5+.011+.478*st,.478*dFdx(p),.478*dFdy(p)).rgb;
}
float pile(vec3 p,vec3 n){
 vec3 w=pow(abs(n),vec3(5.));
 w/=max(.01,w.x+w.y+w.z);
 vec3 f=vec3(fabric(p.zy,vec2(0.)).g,fabric(p.xz,vec2(0.)).g,fabric(p.xy,vec2(0.)).g);
 return dot(f,w)-.815;
}
vec3 upholstery(vec3 base,vec3 p,vec3 n,float fres,int kind,vec2 uv,int room){
 // A raking highlight picks out the yarn on the rounded edge of the seat.
 if(kind==25){
   float thread=pile(p*3.94,n);
   return base*(1.+.91*thread+.045*(fleck(p.xy*438.)-.5))+.092*fres;
 }
 if(kind==33){
   vec3 yarn=fabric(uv*vec2(3.8,5.8),vec2(1.,0.));
   if(room!=pavilionSlot)return base*(.52+1.19*yarn.r)*(1.+.24*fres);
   return mix(yarn,base,.16)*(1.+.42*fres);
 }
 if(kind==34){
   vec2 coord=p.xz+(room==pavilionSlot?vec2(0.,7.7):vec2(2.48,2.88));
   float tuft=fabric(coord*2.6,vec2(0.,1.)).g-.738;
   float flow=length(coord)+.217*sin(coord.x*2.1+.4*coord.y)+.09*sin(coord.y*2.8);
   float line=1.-smoothstep(.009,.027+fwidth(flow),abs(fract(flow*.87)-.5));
   return mix(base,vec3(.75,.46,.28),.73*line)*(1.+1.038*tuft+.08*(fleck(p.xz*355.)-.5));
 }
 if(kind==2){
   vec2 q=p.xz+vec2(0.,7.7);
   vec2 lumber=p.y>5.?vec2(atan(q.y,q.x)*3.82,length(q)*1.3):abs(n.y)>.65?p.xz:vec2(p.y,p.x+p.z);
   vec3 wood=fabric(lumber,vec2(1.));
   return mix(wood,vec3(dot(wood,vec3(.3,.55,.15))),.37)*base*vec3(1.28,1.88,2.65);
 }
 return base;
}
