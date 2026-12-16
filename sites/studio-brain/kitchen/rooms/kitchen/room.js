// Keep placement and request identity independent of WebGL and the DOM.
export const hearthZ = -7.7
export const kitchenRoom = {
  id: 'kitchen',
  name: 'KITCHEN',
  label: 'Design the Mirage world',
  mark: './mark-base.webp',
  icon: './mark-base.webp',
  x: 0.5,
  pavilion: true,
  ink: '#ffcb85',
  landingLeft: -5.2,
  landingRight: 8.65,
  beam: { x: 0, z: hearthZ, y: .588, radius: .43, height: 1.04 },
  mainStation: { x: 0, z: hearthZ, y: 1.35, width: 2.5, normal: 0, travel: Math.PI, fit: true },
  logStation: { x: 6.65, z: -5.16, y: 1.32, width: 2.52, normal: 1.94, travel: .055 },
}
