import * as T from 'three'

// Resolve the scene in linear HDR. March through the actual cached sun map at
// quarter resolution, then gather light with a separable optical blur.
export function optics(renderer, camera) {
  const hdr = renderer.extensions.has('EXT_color_buffer_float')
  const type = hdr ? T.HalfFloatType : T.UnsignedByteType
  const buffer = new T.WebGLRenderTarget(1, 1, {
    type,
    depthTexture: new T.DepthTexture(1, 1),
    samples: hdr && !matchMedia('(pointer:coarse)').matches ? 2 : 0,
  })
  const halo = new T.WebGLRenderTarget(1, 1, { type, depthBuffer: false })
  const temp = halo.clone()
  const lens = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2)
  const stage = new T.Scene()
  const frame = new T.Mesh(new T.PlaneGeometry(2, 2))
  stage.add(frame)
  const pixel = { value: new T.Vector2() }
  const clipping = { value: new T.Vector2(camera.near, camera.far) }
  const vertexShader = `varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`
  const depth = `varying vec2 v;
    uniform sampler2D colorMap,zMap;
    uniform vec2 pixel,clipping;
    float depth(vec2 p){
      float z=texture2D(zMap,p).r;
      return clipping.x*clipping.y/mix(clipping.y,clipping.x,z);
    }`
  const uniforms = {
    colorMap: { value: buffer.texture },
    zMap: { value: buffer.depthTexture },
    pixel,
    clipping,
  }
  const haze = new T.ShaderMaterial({
    vertexShader,
    uniforms: {
      ...uniforms,
      sunDepth: { value: null },
      lightFromView: { value: new T.Matrix4() },
      sunColor: { value: new T.Color() },
      invLens: { value: new T.Matrix4() },
    },
    fragmentShader:
      depth +
      `
    #include <packing>
    uniform sampler2D sunDepth;
    uniform mat4 lightFromView,invLens;
    uniform vec3 sunColor;
    void main(){
      float dist=min(15.,depth(v));
      vec3 p=(invLens*vec4(v*2.-1.,1.,1.)).xyz;
      vec3 dir=(lightFromView*vec4(p,0.)).xyz;
      vec3 start=lightFromView[3].xyz;
      float shift=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005838))));
      float fog=0.;
      for(int i=0;i<24;i++){
        float t=(float(i)+shift)*dist/24.;
        vec3 q=start+dir*t;
        float z=unpackRGBAToDepth(texture2D(sunDepth,q.xy));
        fog+=step(q.z,z)*exp(-t*.073);
      }
      vec3 bright=vec3(0.);
      for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
        vec3 c=texture2D(colorMap,v+vec2(float(i),float(j))*pixel*1.36).rgb;
        bright+=min(vec3(5.),max(c-vec3(.81),vec3(0.)));
      }
      gl_FragColor=vec4(fog*dist/24.*sunColor*.0018+bright*.014,1.);
    }`,
  })
  const blur = new T.ShaderMaterial({
    vertexShader,
    uniforms: { source: { value: null }, axis: { value: new T.Vector2() } },
    fragmentShader: `varying vec2 v;uniform sampler2D source;uniform vec2 axis;
      void main(){
        vec3 c=texture2D(source,v).rgb*.194;
        c+=(texture2D(source,v-axis*1.4).rgb+texture2D(source,v+axis*1.4).rgb)*.292;
        c+=(texture2D(source,v-axis*3.24).rgb+texture2D(source,v+axis*3.24).rgb)*.101;
        c+=(texture2D(source,v-axis*5.1).rgb+texture2D(source,v+axis*5.1).rgb)*.01;
        gl_FragColor=vec4(c,1.);
      }`,
  })
  const finish = new T.ShaderMaterial({
    vertexShader,
    uniforms: { ...uniforms, bloom: { value: halo.texture }, exposure: { value: 1 } },
    fragmentShader:
      depth +
      `
    uniform sampler2D bloom;
    uniform float exposure;
    float contact(vec2 d,float z){
      vec2 diff=z-vec2(depth(v-d),depth(v+d));
      float scale=length(d)*z;
      vec2 q=diff/(scale+abs(diff));
      return clamp(q.x+q.y-.035,0.,1.)*(1.-smoothstep(.28,1.12,min(abs(diff.x),abs(diff.y))));
    }
    void main(){
      float z=depth(v);
      vec3 c=texture2D(colorMap,v).rgb;
      float occ=0.;
      vec2 d=vec2(.86,.51);
      for(int i=0;i<8;i++){
        float s=(float(i)+1.)*.125;
        d=mat2(.737,-.676,.676,.737)*d;
        vec2 t=pixel*d*(1.+s*s*clamp(124./z,4.,34.));
        if(z<22.)occ+=contact(t,z);
      }
      c*=1.-min(.44,occ*.089);
      c=(c+texture2D(bloom,v).rgb)*exposure;
      c*=1.-.33*dot(v-.5,v-.5);
      c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);
      c=mix(vec3(dot(c,vec3(.21,.72,.07))),c,.955);
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`,
  })
  function pass(material, target) {
    frame.material = material
    renderer.setRenderTarget(target)
    renderer.render(stage, lens)
  }
  return {
    resize() {
      const dim = new T.Vector2()
      renderer.getDrawingBufferSize(dim)
      buffer.setSize(dim.x, dim.y)
      pixel.value.set(1 / dim.x, 1 / dim.y)
      for (const rt of [halo, temp]) rt.setSize(Math.ceil(dim.x / 4), Math.ceil(dim.y / 4))
    },
    draw({ scene, sun, design }) {
      finish.uniforms.exposure.value = design.exposure ?? 1
      renderer.setRenderTarget(buffer)
      renderer.render(scene, camera)
      const u = haze.uniforms
      u.invLens.value.copy(camera.projectionMatrixInverse)
      u.lightFromView.value.multiplyMatrices(sun.shadow.matrix, camera.matrixWorld)
      u.sunDepth.value = sun.shadow.map.texture
      u.sunColor.value.copy(sun.color).multiplyScalar(sun.intensity)
      pass(haze, halo)
      blur.uniforms.source.value = halo.texture
      blur.uniforms.axis.value.set(1.35 / halo.width, 0)
      pass(blur, temp)
      blur.uniforms.source.value = temp.texture
      blur.uniforms.axis.value.set(0, 1.35 / halo.height)
      pass(blur, halo)
      pass(finish, null)
    },
  }
}
