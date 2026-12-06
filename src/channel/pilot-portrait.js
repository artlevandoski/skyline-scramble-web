// The player's pilot, seen face-on from the instrument panel: Spitfire Mk I cockpit, 1940 RAF kit
// (B-type helmet, Mk III goggles, Type D oxygen mask, Irvin jacket, Mae West, Sutton harness).
// The face is always hidden behind goggles and mask, so the pilot reads as the player.
// Drawn as an SVG (layered: sky / cockpit frame / pilot kit, so other aircraft and eras can swap
// layers) and rasterised once into an Image for the side panel.

export const PORTRAIT_W = 440, PORTRAIT_H = 470;

function cr(pts) {
  let d = `M${pts[0][0]},${pts[0][1]}`;
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0]},${p2[1]}`;
  }
  return d + 'Z';
}
// symmetric outline from the right half (top centre -> bottom centre)
const sym = (r) => cr([...r, ...r.slice(1, -1).reverse().map(([x, y]) => [440 - x, y])]);
const M = (s) => `<g transform="translate(440,0) scale(-1,1)">${s}</g>`;
// hard-edged light/shadow plane gradient, light from the upper left
const G = (id, l, m, s, mid = 0.5, y2 = 0.25) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="${y2}"><stop offset="0" stop-color="${l}"/><stop offset="${mid - 0.07}" stop-color="${l}"/><stop offset="${mid + 0.03}" stop-color="${m}"/><stop offset="1" stop-color="${s}"/></linearGradient>`;

const helmet = sym([[220, 98], [247, 102], [267, 117], [280, 141], [286, 174], [287, 210], [285, 246], [281, 276], [273, 302], [259, 322], [241, 334], [220, 338]]);
const brow = sym([[220, 176], [250, 178], [276, 184], [288, 194], [287, 202], [274, 196], [248, 190], [220, 188]]);
const mask = sym([[220, 230], [233, 234], [246, 248], [256, 270], [262, 295], [258, 316], [246, 331], [220, 340]]);
const collar = sym([[220, 326], [250, 330], [280, 326], [304, 342], [318, 368], [306, 388], [274, 382], [246, 372], [220, 370]]);
const torso = sym([[220, 348], [272, 352], [334, 364], [388, 388], [424, 428], [446, 470], [220, 470]]);
const maeR = cr([[226, 388], [266, 380], [306, 392], [328, 428], [334, 470], [228, 470]]);
const lensR = cr([[226, 203], [252, 196], [277, 196], [290, 207], [292, 226], [282, 240], [256, 245], [232, 241], [225, 224]]);
const rimR = cr([[221, 197], [252, 188], [282, 188], [298, 203], [300, 229], [287, 248], [256, 253], [229, 249], [218, 224]]);
const earR = cr([[280, 232], [292, 246], [296, 264], [292, 282], [280, 294], [276, 262]]);

function svg() {
  const quilt = (col) => [0, 1, 2].map((i) => `<path d="M${238 + i * 4} ${396 + i * 22} C270 ${392 + i * 22} 300 ${404 + i * 22} ${318 - i * 2} ${428 + i * 22}" stroke="${col}" stroke-width="1.6" fill="none" opacity=".75"/>`).join('');
  const rivets = [[40, 200], [44, 260], [48, 320], [52, 380], [398, 200], [394, 260], [390, 320], [386, 380], [110, 70], [160, 56], [280, 56], [330, 70]]
    .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.2" fill="#6a7360"/>`).join('');
  const bolts = [[150, 130], [290, 130], [144, 330], [296, 330], [220, 100]]
    .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.2" fill="#6b706e"/><circle cx="${x}" cy="${y}" r="1.4" fill="#2a2c2b"/>`).join('');
  const weave = [...Array(10).keys()].map((i) => `<path d="M${290 - i * 4.2} ${362 + i * 11} L${304 - i * 4.2} ${364 + i * 11}"/>`).join('');
  const fluff = [...Array(18).keys()].map((i) => { const t = i / 17, x = 170 + t * 100, y = 352 + Math.sin(t * Math.PI) * 14; return `<path d="M${x.toFixed(1)} ${y.toFixed(1)} q3 -6 7 -2"/>`; }).join('');
  const ribs = [...Array(13).keys()].map((i) => `<path d="M209 ${342 + i * 7.6} Q220 ${338 + i * 7.6} 231 ${342 + i * 7.6}" stroke="#555c4c" stroke-width="2.2" fill="none"/>`).join('');
  const screws = [[232, 201], [286, 203], [287, 236], [234, 240]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.6" fill="#c4c2ae"/><circle cx="${440 - x}" cy="${y}" r="1.6" fill="#d8d6c2"/>`).join('');
  const grille = [[-5, -5], [0, -6], [5, -5], [-6, 0], [0, 0], [6, 0], [-5, 5], [0, 6], [5, 5]].map(([dx, dy]) => `<circle cx="${220 + dx}" cy="${296 + dy}" r="1.3" fill="#4a4e51"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${PORTRAIT_W}" height="${PORTRAIT_H}" viewBox="0 0 440 470">
<defs>
 <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2f5878"/><stop offset=".55" stop-color="#8aabbd"/><stop offset=".63" stop-color="#c7d3d6"/><stop offset=".64" stop-color="#7f8b69"/><stop offset="1" stop-color="#46523b"/></linearGradient>
 ${G('helm', '#8e6848', '#5c3f2a', '#2b1e15', 0.46)}
 ${G('ear', '#76553a', '#4a3424', '#23170f', 0.4)}
 ${G('brow', '#6e4e34', '#46301f', '#1f150e', 0.46)}
 ${G('jack', '#6c4d35', '#4a3424', '#20150d', 0.44, 0.4)}
 ${G('coll', '#ece0c6', '#c8b896', '#8a7c60', 0.44)}
 ${G('mae', '#dcbc54', '#b8952e', '#6c581c', 0.45, 0.4)}
 ${G('mask', '#8a9276', '#5d644d', '#2c3025', 0.48)}
 ${G('strap', '#c2b591', '#9e9271', '#5c5440', 0.45)}
 ${G('arm', '#535756', '#3a3d3c', '#1e2020', 0.5)}
 ${G('band', '#4a4b40', '#33342b', '#191a15', 0.46)}
 <linearGradient id="lens" x1="0" y1="0" x2=".2" y2="1"><stop offset="0" stop-color="#25445b"/><stop offset=".44" stop-color="#96b1be"/><stop offset=".5" stop-color="#dfe7e8"/><stop offset=".53" stop-color="#6b7856"/><stop offset=".75" stop-color="#3e4a32"/><stop offset="1" stop-color="#151a12"/></linearGradient>
 <linearGradient id="rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4a5040"/><stop offset=".5" stop-color="#262a20"/><stop offset="1" stop-color="#121410"/></linearGradient>
 <radialGradient id="soft" cx=".32" cy=".22" r=".55"><stop offset="0" stop-color="#ffe9cc" stop-opacity=".28"/><stop offset="1" stop-color="#ffe9cc" stop-opacity="0"/></radialGradient>
 <radialGradient id="vig" cx=".5" cy=".45" r=".78"><stop offset=".6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".6"/></radialGradient>
 <filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" seed="7"/><feColorMatrix values="0 0 0 0 .5  0 0 0 0 .46  0 0 0 0 .4  0 0 0 .5 0"/></filter>
 <filter id="tex"><feTurbulence type="fractalNoise" baseFrequency="1.4" numOctaves="3" seed="3"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1.1 -.42"/><feComposite in2="SourceGraphic" operator="in"/></filter>
 <filter id="fluff"><feTurbulence type="turbulence" baseFrequency=".18" numOctaves="2" seed="5"/><feDisplacementMap in="SourceGraphic" scale="9"/></filter>
</defs>
<rect width="440" height="470" fill="url(#sky)"/>
<path d="M0 300 L70 297 L120 301 L170 298" stroke="#efece0" stroke-width="3" fill="none" opacity=".6"/>
<path d="M280 298 L340 295 L440 300" stroke="#efece0" stroke-width="3" fill="none" opacity=".6"/>
<g fill="#6f7d58" opacity=".55"><rect x="6" y="312" width="38" height="12"/><rect x="50" y="316" width="52" height="11"/><rect x="18" y="330" width="60" height="10"/><rect x="334" y="313" width="46" height="12"/><rect x="384" y="318" width="50" height="11"/></g>
<ellipse cx="70" cy="150" rx="64" ry="11" fill="#eef3f5" opacity=".5"/><ellipse cx="380" cy="118" rx="54" ry="9" fill="#eef3f5" opacity=".4"/>
<path d="M0 0 H440 V470 H408 C408 300 396 150 354 90 C322 58 264 48 220 48 C176 48 118 58 86 90 C44 150 32 300 32 470 H0Z" fill="#252a20"/>
<path d="M32 470 C32 300 44 150 86 90 C118 58 176 48 220 48 C264 48 322 58 354 90 C396 150 408 300 408 470" stroke="#58624b" stroke-width="3.5" fill="none"/>
<path d="M58 470 C60 330 68 210 96 128 M382 470 C380 330 372 210 344 128" stroke="#252a20" stroke-width="12" fill="none"/>
<path d="M53 470 C55 330 63 210 91 128 M377 470 C375 330 367 210 339 128" stroke="#4c5541" stroke-width="1.5" fill="none"/>
${rivets}
<g stroke="#ffffff" stroke-width="1" fill="none" opacity=".18"><path d="M120 130 C150 120 170 124 190 140"/><path d="M300 160 C320 150 330 156 340 170"/><path d="M110 240 C120 236 130 238 138 244"/></g>
<path d="M66 360 L98 356 L102 436 L70 440Z" fill="#30382a" stroke="#4c5541" stroke-width="2"/>
<path d="M76 370 L94 367 L96 424 L91 425 L89 373 L78 375Z" fill="#9a2d24"/><circle cx="92" cy="370" r="2" fill="#c9c9c0"/>
<path d="M138 118 C148 98 190 90 220 90 C250 90 292 98 302 118 L312 340 L128 340Z" fill="url(#arm)"/>
<path d="M138 118 C148 98 190 90 220 90 C250 90 292 98 302 118" stroke="#6b706e" stroke-width="2" fill="none"/>
${bolts}
<path d="M196 0 L244 0 L240 22 L200 22Z" fill="#1c1f18"/>
<rect x="164" y="20" width="112" height="32" rx="6" fill="#1a1d16"/><rect x="170" y="25" width="100" height="22" rx="3" fill="#7d98a6"/>
<path d="M170 25 L222 25 L192 47 L170 47Z" fill="#b8cad2" opacity=".55"/><rect x="164" y="20" width="112" height="32" rx="6" fill="none" stroke="#3b4134" stroke-width="2"/>
<path d="${torso}" fill="url(#jack)"/>
<path d="${torso}" fill="#000" filter="url(#tex)" opacity=".25"/>
<path d="M96 420 C126 398 158 388 192 384 M344 420 C314 398 282 388 248 384 M70 450 C90 432 110 424 130 420" stroke="#8a6a4c" stroke-width="2" fill="none" opacity=".55"/>
<path d="M372 402 C384 420 392 440 396 470" stroke="#1a110b" stroke-width="3" fill="none" opacity=".6"/>
<path d="${maeR}" fill="url(#mae)"/>${M(`<path d="${maeR}" fill="#caa73e"/>`)}
${quilt('#7f6620')}${M(quilt('#9c7f28'))}
<path d="M152 402 C140 396 132 404 136 416 L142 440" stroke="#2c2a22" stroke-width="5" fill="none" stroke-linecap="round"/><circle cx="142" cy="444" r="5" fill="#6d6a5c"/>
<path d="M286 352 L308 356 L266 470 L242 470Z" fill="url(#strap)"/>${M(`<path d="M286 352 L308 356 L266 470 L242 470Z" fill="#b6a986"/>`)}
<g stroke="#7a7058" stroke-width="1" opacity=".7">${weave}</g>
<g fill="#a3a9ac" stroke="#3a3f42" stroke-width="1.5"><rect x="262" y="396" width="28" height="18" rx="2"/><rect x="150" y="396" width="28" height="18" rx="2"/></g>
<g fill="#5e6467"><rect x="268" y="401" width="16" height="8" rx="1"/><rect x="156" y="401" width="16" height="8" rx="1"/></g>
<rect x="196" y="438" width="48" height="32" rx="6" fill="#8f9598" stroke="#3a3f42" stroke-width="2"/>
<circle cx="220" cy="454" r="9" fill="#5a5f62"/><circle cx="220" cy="454" r="4" fill="#2c2f31"/><path d="M226 448 L240 440" stroke="#c4c9cc" stroke-width="3" stroke-linecap="round"/>
<path d="${collar}" fill="url(#coll)" filter="url(#fluff)"/>
<g stroke="#9c8e70" stroke-width="1.2" fill="none" opacity=".7">${fluff}</g>
<path d="M220 332 C220 380 222 410 220 440" stroke="#1d201a" stroke-width="20" fill="none" stroke-linecap="round"/>
<path d="M214 336 C214 380 216 410 214 440" stroke="#454b3e" stroke-width="4" fill="none" opacity=".9"/>
${ribs}
<path d="${helmet}" fill="url(#helm)"/>
<path d="${helmet}" fill="#000" filter="url(#tex)" opacity=".35"/>
<path d="${helmet}" fill="url(#soft)"/>
<path d="M216 100 L216 186 M224 100 L224 186" stroke="#d6b28a" stroke-width="1.1" stroke-dasharray="2.5 2.5" opacity=".6"/>
<path d="M188 108 C174 136 166 164 162 192 M252 108 C266 136 274 164 278 192" stroke="#d6b28a" stroke-width="1.1" stroke-dasharray="2.5 2.5" fill="none" opacity=".45"/>
<path d="M160 300 C170 320 190 334 212 338 M280 300 C270 320 250 334 228 338" stroke="#1b120c" stroke-width="2" fill="none" opacity=".7"/>
<path d="M172 122 C186 108 204 102 220 102" stroke="#d8b089" stroke-width="5" fill="none" stroke-linecap="round" opacity=".5"/>
<path d="M166 154 C170 146 176 140 182 138" stroke="#d8b089" stroke-width="3" fill="none" stroke-linecap="round" opacity=".35"/>
<path d="${earR}" fill="url(#ear)"/>${M(`<path d="${earR}" fill="#6a4c34"/>`)}
<path d="M284 244 C290 256 290 270 284 284" stroke="#1a110b" stroke-width="1.6" fill="none"/>${M('<path d="M284 244 C290 256 290 270 284 284" stroke="#3b2a1c" stroke-width="1.6" fill="none"/>')}
<path d="${brow}" fill="url(#brow)"/>
<path d="M168 186 C190 180 250 180 272 186" stroke="#c39a72" stroke-width="1" stroke-dasharray="2 2" fill="none" opacity=".6"/>
<path d="M150 290 C142 318 146 342 162 362" stroke="#1d1d1a" stroke-width="3" fill="none"/>
<path d="M134 222 C164 214 276 214 306 222" stroke="url(#band)" stroke-width="14" fill="none" stroke-linecap="round"/>
<path d="M134 217 C164 209 276 209 306 217" stroke="#5c5d50" stroke-width="1.2" fill="none" stroke-dasharray="1.5 3"/>
<rect x="294" y="212" width="14" height="18" rx="2" fill="#8d8c80" stroke="#3a3a33" stroke-width="1.4"/><rect x="132" y="212" width="14" height="18" rx="2" fill="#a3a296" stroke="#3a3a33" stroke-width="1.4"/>
<path d="${rimR}" fill="url(#rim)"/>${M(`<path d="${rimR}" fill="#353a2d"/>`)}
<path d="${lensR}" fill="url(#lens)"/>${M(`<path d="${lensR}" fill="url(#lens)"/>`)}
<path d="M230 214 C248 204 270 202 288 210" stroke="#1b2228" stroke-width="2.2" fill="none" opacity=".55"/>${M('<path d="M230 214 C248 204 270 202 288 210" stroke="#1b2228" stroke-width="2.2" fill="none" opacity=".55"/>')}
<path d="M236 209 L262 203" stroke="#fff" stroke-width="2.6" opacity=".6" stroke-linecap="round"/>
${M('<path d="M234 209 L270 202" stroke="#fff" stroke-width="3.4" opacity=".85" stroke-linecap="round"/><path d="M240 236 L258 239" stroke="#fff" stroke-width="1.8" opacity=".5" stroke-linecap="round"/><circle cx="282" cy="210" r="2.4" fill="#fff" opacity=".8"/>')}
<path d="${lensR}" fill="none" stroke="#9c9a86" stroke-width="1.6" opacity=".8"/>${M(`<path d="${lensR}" fill="none" stroke="#b9b7a2" stroke-width="1.6" opacity=".9"/>`)}
${screws}
<path d="M212 214 C216 210 224 210 228 214 L228 226 C224 230 216 230 212 226Z" fill="#1c1e18" stroke="#4a4d40" stroke-width="1.2"/>
<path d="M178 266 L140 252 M262 266 L300 252" stroke="#3a3e30" stroke-width="5" stroke-linecap="round"/>
<path d="M182 300 L146 296 M258 300 L294 296" stroke="#3a3e30" stroke-width="4" stroke-linecap="round" opacity=".85"/>
<circle cx="142" cy="252" r="4.5" fill="#b4b3a8" stroke="#4a4a42" stroke-width="1"/><circle cx="298" cy="252" r="4.5" fill="#9a998e" stroke="#4a4a42" stroke-width="1"/>
<path d="${mask}" fill="url(#mask)"/>
<path d="${mask}" fill="#000" filter="url(#tex)" opacity=".18"/>
<path d="M220 234 L220 274" stroke="#a9b195" stroke-width="2" opacity=".7"/>
<path d="M220 234 C212 252 204 272 196 300 M220 234 C228 252 236 272 244 300" stroke="#262a20" stroke-width="1.8" fill="none" opacity=".5"/>
<path d="M188 254 C184 272 184 292 190 310" stroke="#b2b99e" stroke-width="2.4" fill="none" opacity=".7" stroke-linecap="round"/>
<path d="M204 330 C214 336 226 336 236 330" stroke="#25291f" stroke-width="2" fill="none" opacity=".6"/>
<circle cx="248" cy="276" r="9" fill="#3c4134"/><circle cx="248" cy="276" r="9" fill="none" stroke="#7d8570" stroke-width="1.6"/><path d="M243 276 L253 276 M248 271 L248 281" stroke="#1d2019" stroke-width="2"/>
<circle cx="220" cy="296" r="20" fill="#232527"/><circle cx="220" cy="296" r="20" fill="none" stroke="#83898c" stroke-width="2.6"/>
<circle cx="220" cy="296" r="13" fill="#141516"/>${grille}
<path d="M206 288 A15 15 0 0 1 226 280" stroke="#d2d6d9" stroke-width="2" fill="none" opacity=".8"/>
<path d="M238 304 C252 316 262 330 266 352" stroke="#1d1d1a" stroke-width="2.4" fill="none"/>
<path d="M0 418 C120 448 320 448 440 418 L440 470 L0 470Z" fill="#13160f"/>
<path d="M0 418 C120 448 320 448 440 418" stroke="#3b4134" stroke-width="3" fill="none"/>
<path d="M0 426 C120 456 320 456 440 426" stroke="#2a2f24" stroke-width="1.5" fill="none"/>
<rect width="440" height="470" fill="url(#vig)"/>
<rect width="440" height="470" filter="url(#grain)" opacity=".14"/>
</svg>`;
}

let img = null;
// Returns the portrait Image (ready once img.complete is true).
export function pilotPortrait() {
  if (!img) {
    img = new Image();
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg());
  }
  return img;
}
