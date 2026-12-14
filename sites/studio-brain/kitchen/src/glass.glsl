in vec3 point,norm,local;
uniform sampler2D scene;
uniform mat4 vp;
uniform vec2 res;
out vec4 pixel;
void main(){
  vec3 N=normalize(norm),D=normalize(point-eye);
  if(dot(N,D)>0.)N=-N;
  vec3 R=reflect(D,N);
  vec2 screen=gl_FragCoord.xy/res;
  // Lateral displacement through a curved slab of low-iron glass.
  // Project the exit point back into the opaque scene, limiting the
  // offset at arm's length and fading it at the viewport boundary.
  vec3 ray=refract(D,N,1./1.51);
  vec4 exitPoint=vp*vec4(point+ray*(.095/max(.7,-dot(ray,N))),1.);
  vec2 delta=.5*exitPoint.xy/max(.01,exitPoint.w)+.5-screen;
  vec2 margin=min(screen,1.-screen);
  delta*=smoothstep(.0,.04,min(margin.x,margin.y))/max(1.,length(delta)*45.);
  vec3 through=texture(scene,screen+delta).rgb*vec3(.862,.956,.972);
  vec3 shine=environment(R);
  float edge=pow(1.-clamp(dot(-D,N),0.,1.),2.);
  float gleam=pow(max(0.,1.-abs(dot(R.xz,vec2(.8,.6)))),24.);
  vec3 glass=mix(through,shine,.15+.62*edge);
  glass+=vec3(.72,.94,1.)*(.064*gleam+.094*edge);
  // A fine double etch remains visible head-on, where refraction vanishes.
  float width=max(.001,fwidth(local.y));
  float line=abs(abs(local.y-1.06)-.022);
  float etch=1.-smoothstep(.003,.003+width,line);
  glass=mix(glass,vec3(.92,.99,1.),.54*etch*min(1.,.012/width));
  pixel=vec4(glass,1.);
  return;
}
