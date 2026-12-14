// Edit only attributes with a valid response in the current bake. A new
// transform, optical coefficient or sun direction must go through the builder.
export function edit({ $, data, design, change, getContext, refresh }) {
  document.title = design.name
  $('name').textContent = design.name
  document.querySelector('#panel h1').textContent = 'Light & materials'
  for (const key of ['feature', 'plan', 'sound']) $(key).parentElement.hidden = true
  const light = $('light'),
    surface = $('theme')
  surface.parentElement.firstChild.textContent = 'Material'
  for (const id of Object.keys(design.materials)) surface.add(new Option(id, id))
  for (const [i, rig] of design.lights.entries()) light.add(new Option(rig.name, i))
  light.selectedIndex = design.light
  light.onchange = () => {
    design.light = light.selectedIndex
    sync()
    change(design)
  }
  const controls = []
  function control(label, key, min, max, get, set) {
    const row = document.createElement('label'),
      input = document.createElement('input')
    const readout = document.createElement('output')
    input.type = min === null ? 'color' : 'range'
    if (min !== null) Object.assign(input, { min, max, step: 0.01 })
    input.id = key
    row.append(label, input, readout)
    $('edit').append(row)
    function sync() {
      input.value = get()
      readout.value = min === null ? input.value.toUpperCase() : Number(input.value).toFixed(2)
    }
    controls.push(sync)
    input.oninput = () => {
      set(min === null ? input.value : input.valueAsNumber, getContext())
      sync()
      refresh()
    }
    // Re-capture reflections only at the end of a gesture.
    if (key !== 'exposure') input.onchange = () => change(design)
  }
  const finish = () => design.materials[surface.value]
  control(
    'Tint',
    'tint',
    null,
    null,
    () => finish().color,
    (v, c) => {
      finish().color = v
      const m = c?.m[surface.value]
      m?.color.set(v)
      if (m?.emissiveIntensity && finish().emission) m.emissive.set(v)
    },
  )
  control(
    'Roughness',
    'roughness',
    0,
    1,
    () => finish().roughness,
    (v, c) => {
      finish().roughness = v
      if (c) c.m[surface.value].roughness = v
    },
  )
  control(
    'Sun',
    'power',
    0,
    20,
    () => design.lights[design.light].power,
    (v, c) => {
      design.lights[design.light].power = v
      if (c) c.sun.intensity = v
    },
  )
  control(
    'Exposure',
    'exposure',
    0.25,
    3,
    () => design.exposure,
    (v) => (design.exposure = v),
  )
  const sync = () => controls.forEach((f) => f())
  surface.onchange = sync
  sync()
  const { quality, pitch, rays, triangles, mappedFraction } = data.report
  $('note').textContent =
    quality + ' · ' + Math.round(100 * pitch) + ' cm probes · ' + rays + ' rays per probe'
  $('about').textContent =
    triangles.toLocaleString() +
    ' triangles · ' +
    Math.round(100 * mappedFraction) +
    '% of surface area has a full set of texture maps.'
  $('recipe').textContent = 'Save settings'
}
