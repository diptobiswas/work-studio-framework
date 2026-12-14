precision highp float;
uniform sampler2D skyMap, grains;
uniform vec3 eye, sun;
uniform float clock;
float hash(vec2 p){
  vec3 q=fract(vec3(p.xyx)*.1031);
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float noise(vec2 p){return texture(grains,p/512.).r;}
float fleck(vec2 p){return texture(grains,p/512.).g;}
// Project the wind field down the key light. All surfaces see the same
// passing bands, including those under the reflected camera.
float cloudLight(vec3 world){
  vec2 ground=world.xz+world.y*vec2(.95,1.75);
  vec2 st=(ground-clock*vec2(.94,.42))/115.;
  float density=textureLod(grains,st,0.).a;
  return 1.-.41*smoothstep(.31,.72,density);
}
vec3 sky(vec3 d){
  // One complete panorama turn, including the back of the pavilion.
  float k=atan(d.x,-d.z);
  float h=max(0.,d.y);
  vec2 uv=vec2(.222+k*.318309886,.901-h*1.86);
  // The horizon stays fixed while the high clouds travel.
  float high=smoothstep(.073,.31,h);
  // Bound differential drift. A tab left open for hours must not stretch
  // the transition between the moving sky and the fixed mountains.
  uv.x+=high*(.043*sin(clock*.016)+.008*sin(clock*.043));
  uv.y+=high*.009*sin(7.*d.x+5.*d.z+clock*.093);
  // The derivatives of atan jump at the south seam. Use the projected
  // angular differential instead of interpolating across the wrap.
  vec2 tangent=vec2(-d.z,d.x)*.318309886/max(.04,dot(d.xz,d.xz));
  vec2 dx=vec2(dot(tangent,dFdx(d.xz)),dFdx(uv.y));
  vec2 dy=vec2(dot(tangent,dFdy(d.xz)),dFdy(uv.y));
  vec3 c=textureGrad(skyMap,vec2(uv.x,max(.003,uv.y)),dx,dy).rgb;
  vec3 ridge=textureGrad(skyMap,vec2(.975-k*.63661977,.901-h*1.6),dx*vec2(-2.,.86),dy*vec2(-2.,.86)).rgb;
  float band=1.-smoothstep(.049,.11,h);
  c=mix(c,ridge,band*.78);
  c=mix(c,vec3(.222,.408,.717),smoothstep(.33,.82,h));
  c=mix(c,vec3(.96,.727,.765),.075);
  // Cooler overhead extinction leaves the low amber light on the cloud edges.
  c*=mix(vec3(1.025,.976,.975),vec3(.855,.93,1.),high);
  float sunDistance=distance(d,sun);
  float streak=exp(-abs(d.y-sun.y)*55.)*exp(-sunDistance*4.);
  c+=vec3(.31,.148,.041)*exp(-sunDistance*6.)+vec3(.26,.143,.032)*exp(-sunDistance*23.);
  c+=vec3(.135,.078,.029)*streak;
  // Soft low mist, drifting under the high cloud layer. Sample on a circle
  // to join the two sides of the sky behind the pavilion.
  float vapor=textureLod(grains,d.xz*.91-vec2(.94,.42)*clock/115.,1.).a;
  float haze=(1.-smoothstep(.0,.059,h))*(.056+.39*vapor*vapor);
  c=mix(c,vec3(1.,.773,.724),haze);
  c+=vec3(.62,.66,.57)*(1.-smoothstep(.009,.011,sunDistance));
  c+=vec3(.37,.248,.137)*exp(-sunDistance*67.);
  // Low sun scattered through the warm glass of the south pavilion.
  if(eye.z<=12.)return c;
  float pane=smoothstep(12.,17.,eye.z);
  float flare=distance(d,normalize(vec3(.614,.079,.852)));
  c+=pane*vec3(1.,.48,.156)*(.42*exp(-flare*3.4)+.56*exp(-flare*13.)+1.64*(1.-smoothstep(.009,.013,flare)));
  return c;
}
vec3 environment(vec3 d){
  vec3 c=sky(vec3(d.x,abs(d.y),d.z));
  if(d.y<0.)c=mix(c,vec3(.94,.69,.74),.24+min(.44,-d.y*.55));
  return c;
}
float grain(){return (hash(gl_FragCoord.xy)-.5)*.012;}
