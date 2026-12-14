// A few grains in the raking light by the windows. Draw before the lettering
// so dust can never glitter over a project name, receipt or account reading.
const vertex = `
uniform mat4 vp;
uniform vec3 centre;
uniform float radius,clock,pixels;
out float intensity;
float hash(float n){return fract(57.37*fract(n*.3176)*fract(n*.917));}
void main(){
  float i=float(gl_VertexID)+2.;
  float seed=hash(i);
  float t=clock*(.28+.3*seed);
  float a=i*2.39996;
  float h=fract(hash(i+14.)+t*.026);
  vec3 p=centre;
  p.xz+=vec2(cos(a),sin(a))*(.36+.53*hash(i+27.))*radius;
  p.xz+=vec2(.21*sin(t+a),.13*cos(t*1.16+a));
  p.y+=4.6*h+.16*sin(t*1.6+i);
  gl_Position=vp*vec4(p,1.);
  float z=max(.1,gl_Position.w);
  float shaft=.5+.5*sin(p.x*3.7-p.z*1.3+clock*.33);
  float shine=.5+.5*cos(2.8*t+a);
  intensity=smoothstep(.1,.32,h)*(1.-smoothstep(.75,1.,h))
    *smoothstep(.48,1.47,z)*(1.-smoothstep(6.,12.,z))
    *shaft*shine*(.3+.51*seed);
  gl_PointSize=clamp(pixels*(.008+.016*seed)/z,1.,9.);
}`
const fragment = `
precision highp float;
in float intensity;
out vec4 pixel;
void main(){
  vec2 q=2.*gl_PointCoord-1.;
  float d=dot(q,q);
  pixel=vec4(1.,.87,.58,intensity*max(0.,1.-d)*(.29+.71*exp(-6.*d)));
}`

export function sunDust(gl, gpu, program) {
  const shader = program(vertex, fragment)
  return (vp, time, room, shape) => {
    gpu.use(shader)
    const [x, z] = room.at(0, shape.center)
    const u = shader.u
    gl.uniformMatrix4fv(u.vp, false, vp.elements)
    gl.uniform3f(u.centre, x, 0, z)
    gl.uniform1f(u.radius, shape.radius)
    gl.uniform1f(u.pixels, gl.drawingBufferHeight)
    gl.uniform1f(u.clock, time)
    gl.bindVertexArray(null)
    gl.drawArrays(gl.POINTS, 0, 360)
  }
}
