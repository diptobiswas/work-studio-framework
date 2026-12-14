// A common optical field across each model, including its rotating parts.
// Filter the fine lines out before they alias when viewed from the causeway.
vec3 projectedModel(vec3 ink, float rim, float under){
  vec3 cyan=vec3(.14,.91,1.);
  vec3 ice=vec3(.69,1.,.99);
  float h=local.y;
  float pitch=h*41.;
  float detail=1.-smoothstep(.19,.49,fwidth(pitch));
  float line=detail*(.5+.5*cos(6.283185*pitch-clock*.83));
  float dy=abs(h-1.56-1.59*sin(clock*.47+float(room)));
  float sweep=exp(-dy*12.);
  float core=1.-smoothstep(.003,.014+fwidth(h),dy);
  float glint=pow(max(0.,cos(local.x*3.2+local.z*2.3+h*1.7-clock*1.23)),14.);
  if(kind==21||kind==15||kind==23||kind==28){
    // A moving highlight travels along the orbital wires and node caps.
    vec3 wire=mix(ink,cyan,kind==28?.26:.4);
    return mix(wire*(.84+.14*rim),ice,min(1.,.65*glint+.68*sweep+.32*core));
  }
  float edge=smoothstep(.01,.78,rim);
  vec3 c=ink*(.94-.105*line);
  c+=cyan*(.052*line+.18*sweep+.14*under+.16*max(0.,1.46-h));
  c=mix(c,cyan,.58*edge);
  return c+ice*(.25*core+.23*edge+.34*glint*(edge+.12));
}
