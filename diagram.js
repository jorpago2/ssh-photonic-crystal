// Right-handed cross-section. The dot denotes propagation towards the reader.
export function axes(x,y,scale=1) {
  return `<g transform="translate(${x} ${y}) scale(${scale})" fill="#203040" font-family="Arial, Helvetica, sans-serif" font-size="14" font-style="italic">
    <title>Layers along z, height along x, propagation along y out of the page</title>
    <path d="M0 -23V0H26 M-3 -18L0 -23L3 -18 M21 -3L26 0L21 3" fill="none" stroke="#203040" stroke-width="1.5" stroke-linejoin="round"/>
    <circle r="5.6" fill="white" stroke="#203040" stroke-width="1.4"/>
    <circle r="1.9"/>
    <text x="6" y="-19">x</text><text x="-16" y="12">y</text><text x="30" y="4">z</text>
  </g>`;
}
