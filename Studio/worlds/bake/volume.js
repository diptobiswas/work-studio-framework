import * as T from 'three'

// The bake travels with the exported file. Lighting can be changed with no
// native code, server, or GPU ray tracing in the browser.
export async function unpackVolumes(entries) {
  const maps = {}
  for (const [id, entry] of Object.entries(entries)) {
    const { size, origin, pitch, contacts, bytes } = entry
    const [x, y, z] = size
    const data = Uint8Array.from(atob(bytes), (ch) => ch.charCodeAt(0))
    const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))
    const decoded = new Uint8Array(await new Response(stream).arrayBuffer())
    const n = x * y * z * 4
    if (decoded.length !== 2 * n + x * z * contacts * contacts) throw Error('Invalid probe volume')
    const sky = new T.Data3DTexture(decoded.subarray(0, n), x, y, z)
    const bounce = new T.Data3DTexture(decoded.subarray(n, n * 2), x, y, z)
    const ground = new T.DataTexture(decoded.subarray(n * 2), x * contacts, z * contacts, T.RedFormat)
    for (const t of [sky, bounce, ground]) {
      t.magFilter = t.minFilter = T.LinearFilter
      t.needsUpdate = true
    }
    maps[id] = {
      pitch,
      sky,
      bounce,
      ground,
      origin: new T.Vector3(...origin),
      span: new T.Vector3(x * pitch, y * pitch, z * pitch),
    }
  }
  return maps
}

export function illuminate(
  ctx,
  volume,
  { color: tint, power, sky, fill, lamps, basis, reflectance = 0xffffff },
) {
  const { design } = ctx
  const skyColor = new T.Color(sky)
  const color = new T.Color(tint).multiplyScalar(power / Math.PI)
  color.multiply(new T.Color(reflectance).lerp(new T.Color(1, 0.96, 0.9), 0.55))
  ctx.indirect = { value: Number(design.bounce) }
  const uniforms = {
    skyField: { value: volume.sky },
    diffuseField: { value: volume.bounce },
    floorContact: { value: volume.ground },
    fieldOrigin: { value: volume.origin },
    fieldSize: { value: volume.span },
    fieldPitch: { value: volume.pitch },
    keyTints: { value: color },
    skyTints: { value: skyColor.multiplyScalar(fill / Math.PI) },
    lightBasis: { value: new T.Vector3(...basis) },
    warmPower: { value: Math.sqrt(lamps) },
    withBounce: ctx.indirect,
  }
  const used = new Set()
  ctx.scene.traverse((o) => {
    const m = o.material
    if (!m?.isMeshStandardMaterial || m.transparent || m.userData.noIndirect || used.has(m)) return
    used.add(m)
    const customize = m.onBeforeCompile.bind(m)
    const originalKey = m.customProgramCacheKey()
    m.customProgramCacheKey = () => originalKey + '|irradiance-v1'
    m.onBeforeCompile = (shader, renderer) => {
      customize(shader, renderer)
      Object.assign(shader.uniforms, uniforms)
      shader.vertexShader =
        'varying vec3 sitePos;\n' +
        shader.vertexShader.replace(
          '#include <project_vertex>',
          `
        #include <project_vertex>
        vec4 samplePoint=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          samplePoint=instanceMatrix*samplePoint;
        #endif
        sitePos=(modelMatrix*samplePoint).xyz;`,
        )
      shader.fragmentShader =
        `
        varying vec3 sitePos;
        uniform highp sampler3D skyField,diffuseField;
        uniform sampler2D floorContact;
        uniform vec3 fieldOrigin, fieldSize, keyTints, skyTints, lightBasis;
        uniform float fieldPitch, warmPower, withBounce;
      ` +
        shader.fragmentShader.replace(
          '#include <aomap_fragment>',
          `
        #include <aomap_fragment>
        vec3 worldN=inverseTransformDirection(normal,viewMatrix);
        vec3 cell=(sitePos+worldN*fieldPitch*.65-fieldOrigin)/fieldSize;
        vec4 visibleSky=texture(skyField,cell);
        vec4 transport=texture(diffuseField,cell);
        transport*=transport;
        float diffuseSky=visibleSky.r/1.65;
        float facing=dot(worldN,(visibleSky.gba-.5)/1.85);
        float window=clamp(diffuseSky+1.72*facing,0.,1.);
        float floorAO=texture2D(floorContact,(sitePos.xz-fieldOrigin.xz)/fieldSize.xz).r;
        float contact=mix(max(.12,floorAO*floorAO),1.,smoothstep(.025,.56,sitePos.y));
        vec3 skyFill=skyTints*(.13+window*1.16+diffuseSky*.23);
        vec3 wallLight=keyTints*dot(lightBasis,transport.rgb)/2.2;
        vec3 lampLight=vec3(1.,.54,.23)*min(.45,transport.a)*warmPower;
        vec3 gi=(wallLight*1.24+lampLight*.83)*withBounce;
        #ifdef USE_LIGHTMAP
          gi=lightMapIrradiance*withBounce/3.14159265;
        #endif
        #ifdef USE_AOMAP
          contact*=ambientOcclusion;
        #endif
        reflectedLight.indirectDiffuse=material.diffuseColor*(skyFill+gi)*contact;
        reflectedLight.indirectSpecular*=mix(.18,1.,clamp(window+.2,0.,1.))*sqrt(contact);
      `,
        )
    }
  })
}
