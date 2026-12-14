// Diffuse transfer from bake/lounge.h. Ground is a dense horizontal lightmap.
// Other surfaces sample the adjacent pair of slices at this point in the room.
uniform sampler2D loungeMap;
vec3 loungeProbe(vec2 xz,float layer){
  vec2 cell=vec2(mod(layer,6.),floor(layer/6.));
  return textureLod(loungeMap,(vec2(0.,768.)+cell*128.+xz)/vec2(768.,1792.),0.).rgb;
}
vec3 loungeLight(vec3 p,vec3 n,bool ground){
  vec3 field;
  if(ground){
    vec2 st=clamp((p.xz+vec2(8.,15.7))/16.,.001,.999);
    field=textureLod(loungeMap,st*vec2(1.,768./1792.),0.).rgb;
  }else{
    // Bias toward the visible side so dark probes inside upholstery don't leak.
    vec3 coord=(p+.095*n+vec3(8.,0.,15.7))*8.;
    float h=clamp(coord.y-.5,0.,47.);
    vec2 xz=clamp(coord.xz,vec2(.5),vec2(127.5));
    field=mix(loungeProbe(xz,floor(h)),loungeProbe(xz,ceil(h)),fract(h));
  }
  vec3 key=normalize(vec3(-.68,.28,-.68));
  vec3 toLantern=normalize(vec3(0.,3.66,-7.7)-p+vec3(.0001));
  float ambient=field.r;
  float direct=field.g*max(0.,dot(n,key));
  float warmth=field.b*(.57+.43*dot(n,toLantern));
  vec3 bounce=mix(vec3(.46,.29,.24),vec3(.57,.54,.64),.5+.5*n.y);
  return bounce*(.13+.87*ambient*ambient)
       +vec3(1.50,.88,.54)*direct
       +vec3(.99,.58,.29)*warmth;
}
