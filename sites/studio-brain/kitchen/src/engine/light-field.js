// One depth-tested draw per plinth. The fan consists of narrow light sheets
// spaced in three dimensions so the sculpture can occlude individual rays.
const rays = 36
const dust = 112
const vertex = `
uniform mat4 vp;
uniform vec3 origin;
uniform float radius,height,clock;
out vec2 uv;
flat out int layer;
flat out float strength;
float hash(float x){ return fract(sin(x*27.13+8.47)*9731.51); }
void main(){
  int id=gl_VertexID/6, n=gl_VertexID%6;
  vec2 q=vec2(n==0||n==3||n==5?-1.:1.,n==0||n==1||n==3?-1.:1.);
  vec3 p=origin;
  uv=q;
  strength=1.;
  layer=id==0?0:id==1?1:id<=${rays+1}?2:3;
  if(layer==0){
    p.xz+=q*radius;
  }else{
    vec2 right=normalize(vec2(vp[0].x,vp[2].x));
    float seed=float(id), a=hash(seed), b=hash(seed+117.);
    float angle=seed*2.39996+.08*clock;
    vec2 axis=vec2(cos(angle),sin(angle));
    float h=.5+.5*q.y;
    uv.y=h;
    if(layer==1){
      p.y+=h*height;
      p.xz+=right*q.x*radius*(.46+.68*h);
    }else if(layer==2){
      float reach=.48+.52*b;
      p.y+=h*height*reach;
      p.xz+=radius*(axis*mix(.035+.19*a,.42+.59*a,h*reach)
                   +right*q.x*(.012+.064*b*b)*(.6+h));
      strength=(.28+.43*a)*(.83+.17*sin(seed+clock*1.7));
    }else{
      h=fract(a+clock*(.068+.093*b));
      float size=radius*(.005+.014*b*b);
      p.y+=height*h+q.y*size*1.35;
      p.xz+=radius*axis*(.18+.72*hash(seed+81.))*(.6+.5*h)+right*q.x*size;
      strength=smoothstep(.0,.12,h)*(1.-smoothstep(.45,1.,h))*(.45+.55*b);
      uv=q;
    }
  }
  gl_Position=vp*vec4(p,1.);
}`

const fragment = `
precision highp float;
uniform float clock;
in vec2 uv;
flat in int layer;
flat in float strength;
out vec4 pixel;
float stroke(float d,float width,float aa){
  return 1.-smoothstep(max(0.,width-aa),width+aa,abs(d));
}
void main(){
  vec3 cyan=vec3(.12,.86,1.), ice=vec3(.84,1.,1.);
  if(layer==0){
    float r=length(uv), aa=max(.001,fwidth(r)*.55);
    vec2 delta=abs(fract(uv*10.+.5)-.5);
    vec2 footprint=max(fwidth(uv)*10.,vec2(.001));
    vec2 lines=(1.-smoothstep(vec2(.0),.04+footprint*.6,delta))
              *(1.-smoothstep(vec2(.15),vec2(.8),footprint));
    float grid=max(lines.x,lines.y);
    float angle=atan(uv.y,uv.x+.00001);
    float ticks=smoothstep(.64,.95,cos(96.*angle))*(1.-smoothstep(.008,.04,aa));
    float track=stroke(r-.865,.028,aa)*ticks;
    float arc=smoothstep(.12,.18,cos(3.*angle-clock*.25));
    float ring=stroke(r-.948,.008,aa)+stroke(r-.909,.004,aa)*.68
              +stroke(r-.797,.009,aa)*arc+stroke(r-.385,.005,aa)*.78;
    float glow=exp(-30.*abs(r-.942))+.6*exp(-19.*abs(r-.386));
    float hot=exp(-25.*r*r);
    vec3 color=mix(vec3(.018,.105,.195),cyan,
      min(1.,.53*grid+.42*glow+.81*ring+.66*track+hot));
    color=mix(color,ice,min(1.,hot*1.38+.44*ring));
    float alpha=.74+.23*min(1.,ring+track+hot+grid);
    pixel=vec4(color,alpha*(1.-smoothstep(.96,1.,r)));
  }else if(layer==1){
    float core=exp(-9.*uv.x*uv.x-12.*uv.y);
    float mist=exp(-4.*uv.x*uv.x)*pow(1.-uv.y,2.);
    pixel=vec4(mix(cyan,ice,core),.39*mist+.58*core);
  }else if(layer==2){
    float beam=exp(-4.*uv.x*uv.x)*(1.-smoothstep(.0,1.,uv.y));
    pixel=vec4(mix(cyan,ice,.4*beam),beam*strength);
  }else{
    pixel=vec4(ice,strength*exp(-3.8*dot(uv,uv)));
  }
}`

export function lightField(gl, gpu, program) {
  const shader = program(vertex, fragment)
  return (vp, time, x, y, z, radius, height) => {
    gpu.use(shader)
    const u = shader.u
    gl.uniformMatrix4fv(u.vp, false, vp.elements)
    gl.uniform3f(u.origin, x, y, z)
    gl.uniform1f(u.radius, radius)
    gl.uniform1f(u.height, height)
    gl.uniform1f(u.clock, time)
    gl.bindVertexArray(null)
    gl.drawArrays(gl.TRIANGLES, 0, 6 * (2 + rays + dust))
  }
}
