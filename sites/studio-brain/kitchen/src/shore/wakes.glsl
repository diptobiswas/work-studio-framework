precision highp float;
in vec2 coord;
in float phase;
in vec4 color;
out vec4 pixel;
// Two overlapping trains of capillary waves, filtered at grazing angles.
float ring(float r,float age,float w){
  float x=r-.065-age*.79;
  float line=max(.019,w);
  return (1.-smoothstep(.0,line,abs(x))) * (1.-age)*smoothstep(0.,.1,age)
    *min(1.,.023/line);
}
void main(){
  vec2 q=coord*.94;
  float warp=sin(16.*q.y+8.*q.x+phase*6.283)+.5*sin(39.*q.x-25.*q.y);
  q*=1.+.04*warp;
  float a=length(q), b=length(q-vec2(color.x,0.));
  float aa=fwidth(a), ab=fwidth(b);
  float ripple=ring(a,phase,aa)+ring(a,color.w>0.?fract(phase+.5):max(0.,phase-.18),aa)
             +color.y*ring(b,fract(phase+.3),ab);
  ripple*=smoothstep(.0,.21,1.-max(abs(coord.x),abs(coord.y)))*(.61+.19*warp);
  if(color.w==0.)ripple*=1.85*(1.-smoothstep(.7,1.,phase));
  float shade=color.w*.26*exp(-dot(q*vec2(2.75,5.),q*vec2(2.75,5.)));
  pixel=vec4(mix(vec3(.38,.12,.24),vec3(1.,.946,.8),smoothstep(.0,.14,ripple)),
             max(shade,.74*ripple));
}
