import {
  Sphere,
  Frustum,
  Matrix4,
  PerspectiveCamera,
  Vector3,
} from 'three'
import { drawSections, sectioned } from './sections.js'
import { sunDust } from './sun-dust.js'
import { lightField } from './light-field.js'
import { sightlines } from './sightlines.js'
import { device } from './device.js'
import { threadProjector } from './thread-projector.js'
import fabrics from '../upholstery.glsl'
import { displayFor } from '../../rooms/displays.js'
import { roomMaterials } from './room-materials.js'
import light from '../light.glsl'
import lake from '../lake.glsl'
import surface from '../surface.glsl'
import pane from '../glass.glsl'
import projection from '../projection.glsl'
import lettering from '../panels.glsl'
import { annex, annexSigns, landing } from '../annex.js'
import { glazing } from '../glazing.js'
import { wings, inside, pod, pavilion, beamFor } from '../layout.js'
import { terrace, salt } from '../architecture.js'
import { brine } from '../shore/colony.js'
import { shore } from '../shore/index.js'
import { seeded, M } from '../mesh.js'

const header = '#version 300 es\n'
const materials = roomMaterials(wings, displayFor)
const rotation = `mat2 spin(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
const int pavilionSlot=${wings.find((r) => r.pavilion).i};
`
const vertex = `
layout(location=0) in vec3 p;
layout(location=1) in vec3 n;
layout(location=2) in vec3 color;
layout(location=3) in float mode;
layout(location=4) in vec3 xyz;
layout(location=5) in vec2 tex;
layout(location=6) in float station;
uniform mat4 vp;
uniform vec3 eye;
uniform float clock,webShift,boardAspect;
uniform bool westBank;
uniform int liveRoom, occupied, panelMask;
uniform vec4 titleSlot;
uniform vec4 panelAxes;
${rotation}
out vec3 point,norm,tint,local;
out vec2 uv;
flat out int kind,room;
${materials.vertex}
void main(){
  point=p;norm=n;tint=color;kind=int(mode);room=int(station);local=xyz;uv=tex;
#ifdef PANELS
  ${materials.position}if(kind==30){
    vec4 slot=room==occupied?titleSlot:vec4(-1.98,1.26,2.72,-7.94);
    vec2 across=room==occupied?panelAxes.xy:vec2(.876,-.483);
    point.xz+=mat2(n.z,-n.x,n.x,n.z)*(slot.xw+across*((uv.x-.5)*slot.z)-xyz.xz);
    point.y+=slot.y+.29*slot.z+(uv.y-.5)*slot.z*.364-xyz.y;
  }else if((kind==24||kind==44)&&room==pavilionSlot){
    // The roof beacon and hearth mark share the same face tracking.
    vec3 centre=p;
    centre.x+=xyz.x;
    centre.y+=.5-uv.y+.038*sin(clock*1.16+station);
    vec3 toward=normalize(eye-centre);
    vec3 right=normalize(cross(vec3(0.,1.,0.),toward));
    vec3 up=cross(toward,right);
    point=centre+(kind==44?1.14:1.67)*(right*(uv.x-.5)+up*(uv.y-.5));
  }
#else
  if(kind==${M.drape}){
    // Both the heading rail and the weighted hem hold still.
    float tension=max(0.,sin(clamp(xyz.y/5.44,0.,1.)*3.14159));
    float wave=dot(p.xz,vec2(.8,1.37))-1.67*clock+xyz.y*.76;
    vec2 offset=tension*vec2(.02*cos(wave),.063*sin(wave));
    point.xz-=offset;
    norm.xz=spin(.067*tension*cos(wave))*n.xz;
    kind=${M.velvet};
  }else if(kind==${M.bark}||kind==${M.maple}){
    // Both sides of every fork sample the same breeze. Only the blades
    // flutter independently, with zero displacement at the attachment.
    float gust=sin(dot(p.xz,vec2(.8,1.37))-clock*1.67);
    float bend=smoothstep(.84,4.1,p.y);
    point.xz+=bend*vec2(.062,.031)*gust;
    point.y+=bend*.026*cos(dot(p.xz,vec2(2.12,.72))-clock*1.98);
    if(kind==${M.maple}){
      float rustle=sin(dot(p,vec3(4.2,7.7,5.1))-clock*4.57);
      point.y+=.028*tex.x*rustle;
      norm.xy=spin(.21*rustle)*n.xy;
    }
  }else if(kind==${M.drift}){
    float seed=dot(tex,vec2(8.5,6.21));
    float phase=fract(seed+clock*(.092+.019*cos(seed)));
    float size=smoothstep(.0,.06,phase)*(1.-smoothstep(.79,1.,phase));
    mat2 flutter=spin(1.49*sin(clock*3.73+seed));
    mat2 twirl=spin(seed+clock*1.87);
    vec3 delta=vec3(tex-xyz.xz,p.y-xyz.y).xzy;
    vec3 q=delta;
    q.xy=flutter*q.xy;
    q.xz=twirl*q.xz;
    norm.xy=flutter*n.xy;
    norm.xz=twirl*norm.xz;
    vec3 offset=q*size;
    offset.y+=(.11-xyz.y)*smoothstep(.0,.87,phase);
    offset.xz+=(.35*vec2(sin(clock*1.67+seed),cos(clock*1.3+seed))+vec2(-.37,-.28)*phase)*size;
    point+=offset-delta;
    local=vec3(tex,xyz.y).xzy+offset*vec3(-1.,1.,-1.);
    kind=${M.leaf};
  }else if(kind==28||kind==31){
    vec3 q=xyz;
    if(kind==28){
      vec2 pivot=vec2(1.014,-3.61);
      vec2 view=eye.xz-vec2(webShift,0.)-point.xz;
      vec2 relative=(westBank?vec2(-view.y,view.x):-view)+xyz.xz-pivot;
      q.xz=pivot+spin(clock*.28+atan(-relative.x,relative.y))*(xyz.xz-pivot);
      q.y+=.06*sin(clock*1.27);
    }
    if(kind==31){
      float flex=smoothstep(.5,2.9,xyz.y);
      float gust=sin(dot(p.xz,vec2(.8,1.37))-clock*1.67);
      float flutter=sin(dot(p,vec3(5.2,4.7,3.1))+clock*3.17);
      q.xz+=flex*vec2(.058*gust+.021*flutter,.026*gust);
      q.y+=flex*.023*flutter;
      norm.xy=spin(flex*flutter*.23)*n.xy;
    }
    vec3 motion=q-xyz;
    point+=westBank?vec3(motion.z,motion.y,-motion.x):motion*vec3(-1.,1.,-1.);
    local=q;
  }
#endif
  point.x+=webShift;
  gl_Position=vp*vec4(point,1.);
#ifdef PANELS
  // The running project uses its usual title projection for Codex.
  if(room==liveRoom && (kind==30 || kind==44))gl_Position=vec4(2.,2.,2.,1.);
#endif
}`
// Glass has no cutouts. Keep it separate so depth rejection can run before
// refraction and sky sampling, even on a GPU with conservative discard rules.
const windowVertex = `
layout(location=0) in vec3 p;
layout(location=1) in vec3 n;
layout(location=4) in vec3 xyz;
uniform mat4 vp;
uniform float webShift;
out vec3 point,norm,local;
void main(){
  point=p+vec3(webShift,0.,0.);
  norm=n;
  local=xyz;
  gl_Position=vp*vec4(point,1.);
}`
const background = `
uniform mat4 rays;
out vec3 ray;
void main(){
  vec2 xy=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);
  ray=(rays*vec4(xy,1.,1.)).xyz;
  gl_Position=vec4(xy,1.,1.);
}`
function grainMap() {
  const rng = seeded(733),
    samples = Array.from({ length: 256 }, () => [
      rng() * 0.8 + 0.1,
      rng() * 0.8 + 0.1,
    ])
  const bytes = new Uint8Array(512 * 512 * 4)
  for (let i = 0; i < 512 * 512; i++) {
    const x = (i % 512) / 32,
      y = (i >> 9) / 32
    let a = 9,
      b = 9
    for (let j = (y | 0) - 1; j <= (y | 0) + 1; j++)
      for (let k = (x | 0) - 1; k <= (x | 0) + 1; k++) {
        const [u, v] = samples[(j & 15) * 16 + (k & 15)]
        const d = (k + u - x) ** 2 + (j + v - y) ** 2
        if (d < a) {
          b = a
          a = d
        } else if (d < b) b = d
      }
    bytes.set(
      [
        255 * rng(),
        255 * rng(),
        255 * Math.max(0, 0.79 - (Math.sqrt(b) - Math.sqrt(a)) * 3),
        0,
      ],
      i * 4,
    )
  }
  // Reuse the spare alpha channel for a periodic cloud transmission field.
  // Interpolate three scales once at startup, not at every shaded sample.
  for (const period of [64, 32, 16]) {
    const weight = period / 112
    for (let y = 0; y < 512; y++) {
      const row = (y - (y % period)) * 512,
        next = (row + period * 512) % (512 * 512)
      const v = (y % period) / period,
        fy = v * v * (3 - 2 * v)
      for (let x = 0; x < 512; x++) {
        const a = x - (x % period),
          b = (a + period) % 512
        const u = (x % period) / period,
          fx = u * u * (3 - 2 * u)
        const top = bytes[4 * (row + a)] * (1 - fx) + bytes[4 * (row + b)] * fx
        const bottom =
          bytes[4 * (next + a)] * (1 - fx) + bytes[4 * (next + b)] * fx
        const k = 4 * (y * 512 + x) + 3
        bytes[k] = Math.min(
          255,
          bytes[k] + weight * (top * (1 - fy) + bottom * fy),
        )
      }
    }
  }
  return bytes
}
// Press · Mirage. Retain Roma’s forward passes, a sun camera and GPU device.
// The reflective planes are view-dependent and share the opaque geometry queues.
export function Press(
  canvas,
  sky,
  display,
  mineral,
  annexLight,
  wool,
  lounge,
  contact,
) {
  const gl = canvas.getContext('webgl2', {
    antialias: true,
    powerPreference: 'high-performance',
    alpha: false,
  })
  if (!gl) throw Error('Mirage requires WebGL 2')
  const camera = new PerspectiveCamera(49, 1, 0.035, 170)
  const vp = new Matrix4(),
    rays = new Matrix4(),
    mirrorVP = new Matrix4()
  const gpu = device(gl),
    buffer = gpu.buffer
  const program = (v, f) =>
    gpu.program(header + v, header + f, 'Press · Mirage')
  const common =
    light +
    rotation +
    `
in vec3 point,norm,tint,local;
in vec2 uv;
flat in int kind,room;
out vec4 pixel;
` +
    projection
  const solid = program(
      vertex,
      common + materials.probes + fabrics + materials.lighting + surface,
    ),
    labels = program(
      '#define PANELS\n' + vertex,
      common +
        materials.fragment +
        lettering.replace('/* ROOM_PANELS */', materials.shade),
    ),
    glazingProgram = program(windowVertex, light + pane),
    horizon = program(background, light + lake.replace('BRINE', String(brine)))
  const lens = new Frustum()
  const road = buffer(terrace()),
    { geometry, clusters } = salt(),
    crystals = buffer(geometry)
  const tex = gl.TEXTURE_2D
  function bind(t, unit = 0) {
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(tex, t)
  }
  function texture(wrap, mips = true) {
    const id = gl.createTexture()
    bind(id)
    gl.texParameteri(tex, gl.TEXTURE_WRAP_S, wrap)
    gl.texParameteri(tex, gl.TEXTURE_WRAP_T, wrap)
    gl.texParameteri(
      tex,
      gl.TEXTURE_MIN_FILTER,
      mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR,
    )
    gl.texParameteri(tex, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    return id
  }
  const skyTex = texture(gl.MIRRORED_REPEAT)
  gl.texImage2D(tex, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sky)
  gl.generateMipmap(tex)
  function painting(img, wrap) {
    const t = texture(wrap)
    gl.texImage2D(tex, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img)
    gl.generateMipmap(tex)
    const extension = gl.getExtension('EXT_texture_filter_anisotropic')
    if (extension)
      gl.texParameterf(tex, extension.TEXTURE_MAX_ANISOTROPY_EXT, 4)
    return t
  }
  const stone = painting(mineral, gl.MIRRORED_REPEAT)
  const extensions = []
  const woolTex = painting(wool, gl.CLAMP_TO_EDGE)
  const contactTex = painting(contact, gl.CLAMP_TO_EDGE)
  const loungeTex = painting(lounge, gl.CLAMP_TO_EDGE)
  const annexTex = painting(annexLight, gl.CLAMP_TO_EDGE)
  const grains = texture(gl.REPEAT)
  gl.texImage2D(
    tex,
    0,
    gl.RGBA,
    512,
    512,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    grainMap(),
  )
  gl.generateMipmap(tex)
  const habitat = shore(gl, gpu, program)
  const dust = sunDust(gl, gpu, program)
  const field = lightField(gl, gpu, program)
  const project = threadProjector(gl, gpu, program, texture, bind)
  const history = threadProjector(gl, gpu, program, texture, bind, true)
  function target(w, h) {
    const id = gl.createFramebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER, id)
    const map = texture(gl.CLAMP_TO_EDGE)
    {
      // Water and polished surfaces sample explicit LODs up to 3.6.
      gl.texParameteri(tex, gl.TEXTURE_MAX_LEVEL, 4)
      gl.texImage2D(tex, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, tex, map, 0)
      gl.bindRenderbuffer(gl.RENDERBUFFER, gl.createRenderbuffer())
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h)
      gl.framebufferRenderbuffer(
        gl.FRAMEBUFFER,
        gl.DEPTH_ATTACHMENT,
        gl.RENDERBUFFER,
        gl.getParameter(gl.RENDERBUFFER_BINDING),
      )
    }
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
      throw Error('Could not set up reflections')
    return { map, id, w, h }
  }
  const small = matchMedia('(pointer:coarse)').matches
  const pool = target(small ? 512 : 1056, small ? 512 : 640),
    scene = texture(gl.CLAMP_TO_EDGE, false)
  function setTarget(target) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, target?.id ?? null)
    gl.viewport(0, 0, target?.w ?? canvas.width, target?.h ?? canvas.height)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
  }
  gl.enable(gl.DEPTH_TEST)
  gl.depthFunc(gl.LEQUAL)
  gl.clearColor(0, 0, 0, 0)
  const sun = new Vector3(-0.323, 0.057, -0.953).normalize()
  // Sampler assignments persist across draws. Only the card, reflection
  // target and framebuffer copy change during a frame.
  const maps = [skyTex, grains, grains, pool.map, stone, annexTex, woolTex, loungeTex, contactTex, scene]
  const samplers = ['skyMap', 'grains', 'displays', 'pool', 'mineral', 'annexMap', 'woolMap', 'loungeMap', 'contactMap', 'scene']
  for (const shader of [solid, labels, horizon, glazingProgram]) {
    gpu.use(shader)
    samplers.forEach((name, unit) => {
      if (shader.u[name]) gl.uniform1i(shader.u[name], unit)
    })
    if (shader.u.sun) gl.uniform3f(shader.u.sun, sun.x, sun.y, sun.z)
  }

  function use(shader, time, view, eye, pass) {
    gpu.use(shader)
    const u = shader.u
    gl.uniform3f(u.eye, eye.x, eye.y, eye.z)
    gl.uniform1f(u.clock, time)
    if (u.res) gl.uniform2f(u.res, canvas.width, canvas.height)
    if (shader === solid) {
      gl.uniform1i(u.pass, pass)
      gl.uniform1f(u.webBuild, 1)
      gl.uniformMatrix4fv(u.vp, false, view.elements)
    } else if (shader === horizon)
      gl.uniformMatrix4fv(u.rays, false, rays.elements)
    else gl.uniformMatrix4fv(u.vp, false, view.elements)
  }
  const water = new Matrix4().makeScale(1, -1, 1)
  const flipped = new Vector3()
  let quality = 1,
    sceneWidth = 0,
    sceneHeight = 0
  function resize(scale = 1) {
    quality = scale
    const w = Math.max(1, canvas.clientWidth),
      h = Math.max(1, canvas.clientHeight)
    const factor =
      Math.min(devicePixelRatio || 1, Math.sqrt(2750000 / (w * h)), 2) * scale
    const width = Math.max(1, Math.floor(w * factor))
    const height = Math.max(1, Math.floor(h * factor))
    camera.aspect = w / h
    camera.fov = 49 + Math.max(0, Math.min(1, 1.45 - w / h)) * 20
    camera.updateProjectionMatrix()
    // The initial ResizeObserver notification repeats the startup size.
    if (width === sceneWidth && height === sceneHeight) return
    canvas.width = sceneWidth = width
    canvas.height = sceneHeight = height
    bind(scene)
    // Match the opaque default framebuffer for copyTexSubImage2D.
    gl.texImage2D(
      tex,
      0,
      gl.RGB,
      canvas.width,
      canvas.height,
      0,
      gl.RGB,
      gl.UNSIGNED_BYTE,
      null,
    )
  }
  resize()
  function render(time, pose) {
    if (gl.isContextLost()) return
    const [x, z, yaw, pitch, y] = pose
    camera.position.set(x, y, z)
    camera.rotation.set(pitch, yaw, 0, 'YXZ')
    camera.updateMatrixWorld()
    vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    rays
      .extractRotation(camera.matrixWorld)
      .multiply(camera.projectionMatrixInverse)
    while (extensions.length < wings.length) {
      const r = wings[extensions.length]
      // More web projects reuse the same shell, collision shape and light map.
      // Only signs, floor segments and the transform vary between them.
      const prototype =
        r.platform !== 'web'
          ? null
          : extensions.find((e) => e.r.platform === 'web')
      if (prototype) r.obstacles = prototype.r.obstacles
      const body = prototype
        ? prototype.body
        : r.pavilion
          ? sectioned(annex(r, true), buffer, lens)
          : buffer(annex(r, true))
      const shift = prototype ? r.x - prototype.r.x : 0
      extensions.push({
        r,
        body,
        glass: prototype ? prototype.glass : buffer(glazing(r)),
        shift,
        glyphs: buffer(annexSigns(r)),
        material: displayFor(r)?.material,
        floor: buffer(landing(r)),
        texture: texture(gl.CLAMP_TO_EDGE),
        sphere: r.pavilion
          ? new Sphere(new Vector3(r.x, 2.75, r.z - pavilion.center), 8.68)
          : new Sphere(new Vector3(r.x + r.s * pod.center, 2.75, r.z + r.c * pod.center), 6.8),
      })
    }
    for (const e of extensions) {
      const card = display.cards.get(e.r)
      if (!card || (card === e.card && card.rev === e.rev)) continue
      e.card = card
      e.rev = card.rev
      bind(e.texture)
      gl.texImage2D(tex, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, card.canvas)
      gl.generateMipmap(tex)
    }
    function drawWings(mirror) {
      for (const e of extensions)
        if (lens.intersectsSphere(e.sphere)) {
          if (!e.r.pavilion)
            gl.uniform1f(solid.u.webBuild, e.card?.built ? 1 : 0)
          gl.uniform1i(solid.u.westBank, e.r.bridge ? 1 : 0)
          gl.uniform1f(solid.u.webShift, e.shift)
          e.body(mirror)
        }
      gl.uniform1i(solid.u.westBank, 0)
      gl.uniform1f(solid.u.webShift, 0)
    }
    function cutouts(view, eye) {
      use(labels, time, view, eye, 0)
      gl.uniform1f(labels.u.boardAspect, camera.aspect)
      for (const e of extensions)
        if (e.body.mask && lens.intersectsSphere(e.sphere)) {
          gl.uniform1f(labels.u.webShift, e.shift)
          e.body.mask()
          gl.uniform1f(labels.u.webShift, 0)
        }
    }
    for (let i = 0; i < maps.length; i++) bind(i === 3 ? grains : maps[i], i)
    setTarget(pool)
    mirrorVP.multiplyMatrices(vp, water)
    use(
      solid,
      time,
      mirrorVP,
      flipped.copy(camera.position).applyMatrix4(water),
      1,
    )
    lens.setFromProjectionMatrix(mirrorVP)
    drawWings(true)
    cutouts(mirrorVP, flipped)
    habitat.draw(vp, time, camera.position, true)
    gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.DEPTH_ATTACHMENT])
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    bind(pool.map, 3)
    gl.generateMipmap(tex)
    setTarget(null)
    use(solid, time, vp, camera.position, 0)
    lens.setFromProjectionMatrix(vp)
    drawWings()
    road()
    for (const e of extensions) e.floor()
    drawSections(clusters, crystals, lens)
    cutouts(vp, camera.position)
    habitat.draw(vp, time, camera.position, false)
    // The horizon is at far depth. Let opaque surfaces reject hidden lake
    // fragments before resolving the scene for the refractive glass.
    use(horizon, time, vp, camera.position, 0)
    gl.bindVertexArray(null)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    habitat.ripples(vp, time, camera.position)
    // Keep the full-resolution resolve only for views with glazing.
    if (
      extensions.some((e) => lens.intersectsSphere(e.sphere))
    ) {
      use(glazingProgram, time, vp, camera.position, 0)
      gl.activeTexture(gl.TEXTURE0 + 9)
      gl.copyTexSubImage2D(tex, 0, 0, 0, 0, 0, canvas.width, canvas.height)
      for (const e of extensions) {
        if (!lens.intersectsSphere(e.sphere)) continue
        gl.uniform1f(glazingProgram.u.webShift, e.shift)
        e.glass()
      }
      gl.uniform1f(glazingProgram.u.webShift, 0)
    }
    gl.depthMask(false)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
    const room = inside(x, z)
    if (room) dust(vp, time, room, room.pavilion ? pavilion : pod)
    gpu.use(labels)
    const slots = room && sightlines(room, camera.position, camera.aspect)
    const log = room && display.history.panel(room)
    const main = slots?.main
    const signal = main && display.threads.get(room)
    gl.uniform1i(labels.u.occupied, room?.i ?? -1)
    gl.uniform4f(labels.u.panelAxes, main?.rightX ?? 1, main?.rightZ ?? 0, 0, -1)
    gl.uniform4f(
      labels.u.titleSlot,
      main?.x ?? 0,
      main?.y ?? 0,
      main?.width ?? 0,
      main?.z ?? 0,
    )
    gl.uniform2f(labels.u.readability, main?.fade ?? 1, 0)
    gl.uniform1i(labels.u.liveRoom, signal ? room.i : -1)
    // The rotating beacon extends above the pavilion body sphere.
    for (const e of extensions)
      if (e.card && (e.r.pavilion || lens.intersectsSphere(e.sphere))) {
        bind(e.texture, 2)
        if (e.material) gl.uniform1i(labels.u.panelMask, e.card.mask ?? 0)
        e.glyphs()
      }
    const beam = room && beamFor(room)
    if (beam) {
      const [px, pz] = room.at(beam.x, beam.z)
      field(vp, time, px, beam.y, pz, beam.radius, beam.height)
    }
    if (log) history(room, log, vp, slots.log)
    project(room, signal, vp, main)
    gl.disable(gl.BLEND)
    gl.depthMask(true)
  }
  return {
    render,
    step: habitat.step,
    camera,
    gl,
    resize,
    get scale() {
      return quality
    },
  }
}
