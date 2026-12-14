in vec3 ray;
out vec4 pixel;
uniform sampler2D pool;
uniform vec2 res;

void main(){
  vec3 d=normalize(ray);
  float reach=(eye.y - BRINE)/max(.0001,-d.y);
  vec2 p=eye.xz+d.xz*reach;
  float near=1.-smoothstep(14.,82.,reach);
  vec2 slope=vec2(0.), swell=vec2(0.), chop=vec2(0.);
  vec3 r=d;
  if(reach<300.){
    // Cross two bands of wind-driven capillaries. World-space mip gradients
    // remove the fine bands toward the horizon without freezing the big waves.
    vec2 wind=vec2(.93,-.37);
    vec2 q=mat2(wind.x,-wind.y,wind.y,wind.x)*p;
    vec2 drift=vec2(.64,-1.43)*clock*.31;
    float fade=1.-smoothstep(100.,290.,reach);
    swell=(texture(grains,(q*vec2(1.3,8.4)-drift)/512.).rg-.5)*fade;
    chop=(texture(grains,((q+.061*swell)*vec2(5.6,29.)+drift*2.37)/512.).rg-.5)*fade;
    slope=(swell+.47*chop)*vec2(.026,.043);
    r=normalize(vec3(d.x+slope.x,-d.y+slope.y,d.z));
  }else r.y=abs(d.y);
  // A single sky lookup on both sides gives the panorama well-defined
  // gradients even in a pixel quad which straddles the horizon.
  vec3 c=sky(r);
  if(d.y>=-.0001){pixel=vec4(c+grain(),1.);return;}
  vec2 uv=gl_FragCoord.xy/res;
  vec2 margin=min(uv,1.-uv);
  vec2 offset=slope*(.29+.26*near)*smoothstep(.0,.024,min(margin.x,margin.y));
  // Premultiplied planar reflection. Keep fine detail near the foot of an
  // object and spread highlights on rougher patches of water.
  vec4 reflection=textureLod(pool,uv+offset,.31+abs(chop.y)*2.1);
  c=c*(1.-reflection.a)+reflection.rgb;
  float depth=smoothstep(0.,.72,-d.y);
  float brackish=texture(grains,p*.0014).r;
  brackish=mix(.5,brackish,1.-smoothstep(65.,270.,reach));
  vec3 bed=mix(vec3(.715,.504,.645),vec3(.98,.707,.687),brackish);
  c=mix(c,bed,.105+.55*depth);
  c*=1.-(1.-cloudLight(vec3(p.x,0.,p.y)))*near*vec3(.173,.147,.052);
  c+=.08*swell.y+.044*chop.y;
  // A broken sun path is long on the water and narrow across the wind.
  vec2 glint=vec2(dot(r.xz,vec2(sun.z,-sun.x)),r.y-sun.y);
  float lobe=max(0.,dot(r,sun));
  float path=exp(-dot(glint*glint,vec2(725.,41.)))*lobe;
  c+=vec3(1.,.794,.465)*path*(.086+2.1*smoothstep(.13,.43,chop.y+swell.y*.56));
  // Keep the crust fixed as light passes through the brine above it.
  vec2 cell=p*.136;
  vec4 salt=texture(grains,(cell+.024*texture(grains,p/213.).rg)/16.);
  float f=fleck(p*89.);
  float bank=salt.b+.12*noise(p*5.)+.049*f;
  c=mix(c,vec3(.934,.804,.79)+vec3(.143*f-.044),smoothstep(.829,.934,bank)*near);
  c+=.074*near*max(.0,bank-.55)*f;
  c=mix(c,vec3(.896,.728,.79),smoothstep(86.,360.,reach)*.65);
  pixel=vec4(c+grain(),1.);
}
