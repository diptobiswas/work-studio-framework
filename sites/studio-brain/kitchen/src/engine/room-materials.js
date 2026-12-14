// Compile once for the fixed world rooms. Later app registrations use the
// ordinary pod material. No request, app metadata or feed supplies shader text.
export function roomMaterials(rooms, displayFor) {
  const vertex = [], fragment = [], position = [], shade = [], probes = []
  const exclusions = []
  for (const room of rooms) {
    if (room.exhibit === false) exclusions.push('slot!=' + room.i)
    const display = displayFor(room)
    if (display?.probes) probes.push(display.probes)
    const material = display?.material
    if (!material) continue
    const { first, last } = material
    const match = `room==${room.i}&&kind>=${first}&&kind<=${last}`
    vertex.push(material.vertex)
    fragment.push(material.fragment)
    position.push(`if(${match}){point=${material.position}(kind,uv,xyz,point);}else `)
    shade.push(`if(${match}){
      pixel=${material.shade}(kind,uv,displays,dist);
      pixel.a*=face;
      return;
    }`)
  }
  return {
    probes: probes.join('\n'),
    vertex: vertex.join('\n'),
    fragment: fragment.join('\n'),
    position: position.join(''),
    shade: shade.join('\n'),
    lighting: `bool hasExhibit(int slot){return ${exclusions.join('&&') || 'true'};}`,
  }
}
