uniform sampler2D displays;
uniform highp int occupied;
uniform vec2 readability;
void main(){
  float dist=length(point-eye);
  vec3 N=normalize(norm);
  if(kind==11){
    if(!gl_FrontFacing)discard;
    vec2 st=vec2(uv.x,(1.-uv.y)*280./1024.);
    pixel=texture(displays,st);
    return;
  }
  if(kind==24||kind==44){
    if(!gl_FrontFacing)discard;
    pixel=texture(displays,(vec2(336.,666.)+vec2(uv.x,1.-uv.y)*352.)/1024.);
    if(kind==44)pixel.rgb=projectedModel(pixel.rgb,.22,0.);
    return;
  }
  float face=room==occupied?readability.x:1.;
  /* ROOM_PANELS */
  if(kind==30){
    vec2 st=vec2(gl_FrontFacing?uv.x:1.-uv.x,(286.+(1.-uv.y)*373.)/1024.);
    vec4 glyph=texture(displays,st,-.42);
    pixel=vec4(glyph.rgb,glyph.a*face*smoothstep(.4,1.,dist)*(1.-smoothstep(8.,11.,dist)));
    return;
  }
  discard;
}
