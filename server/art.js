// Generates original abstract SVG artwork used for demo posts, avatars, covers and stories.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const PALETTES = {
  dusk: ['#1e1b4b', '#7c3aed', '#f472b6', '#fb923c', '#fde68a'],
  ocean: ['#0c1445', '#2563eb', '#38bdf8', '#a5f3fc', '#f0f9ff'],
  synth: ['#2d0b3a', '#c026d3', '#fb7185', '#fdba74', '#fef3c7'],
  forest: ['#052e2b', '#0f766e', '#34d399', '#a7f3d0', '#fefce8'],
  lavender: ['#2e1065', '#6d28d9', '#a78bfa', '#f0abfc', '#fdf4ff'],
  ember: ['#431407', '#c2410c', '#fb923c', '#fcd34d', '#fff7ed'],
};

export const BAUHAUS = {
  classic: ['#f4efe6', '#e63946', '#1d3557', '#f4a261', '#2a9d8f'],
  playful: ['#fdf6ec', '#ff6b6b', '#4d96ff', '#ffd93d', '#6bcb77'],
  muted: ['#f1ece4', '#d1495b', '#00798c', '#edae49', '#30638e'],
};

const f = (n) => Math.round(n * 10) / 10;
const wrap = (w, h, defs, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><defs>${defs}</defs>${body}</svg>`;

export function mountains(p, r, W = 1200, H = 900) {
  const sunX = W * (0.2 + r() * 0.6);
  const sunY = H * 0.4;
  const defs = `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p[0]}"/><stop offset=".55" stop-color="${p[1]}"/><stop offset="1" stop-color="${p[2]}"/></linearGradient>
<radialGradient id="glow"><stop offset="0" stop-color="${p[4]}" stop-opacity=".75"/><stop offset="1" stop-color="${p[4]}" stop-opacity="0"/></radialGradient>`;
  let body = `<rect width="${W}" height="${H}" fill="url(#sky)"/>`;
  body += `<circle cx="${f(sunX)}" cy="${f(sunY)}" r="${f(H * 0.32)}" fill="url(#glow)"/>`;
  body += `<circle cx="${f(sunX)}" cy="${f(sunY)}" r="${f(H * 0.12)}" fill="${p[4]}"/>`;
  const layers = [
    { base: 0.6, amp: 0.26, fill: p[1], op: 0.6 },
    { base: 0.7, amp: 0.22, fill: p[2], op: 0.75 },
    { base: 0.8, amp: 0.18, fill: p[3], op: 0.85 },
    { base: 0.9, amp: 0.13, fill: p[0], op: 0.95 },
  ];
  for (const l of layers) {
    const base = H * l.base;
    const amp = H * l.amp;
    let d = `M0 ${H} L0 ${f(base - amp * 0.3 * r())}`;
    let peak = r() > 0.5;
    for (let x = 60 + r() * 80; x < W; x += 70 + r() * 110) {
      const y = peak ? base - amp * (0.55 + 0.45 * r()) : base - amp * 0.35 * r();
      d += ` L${f(x)} ${f(y)}`;
      peak = !peak;
    }
    d += ` L${W} ${f(base - amp * 0.3 * r())} L${W} ${H} Z`;
    body += `<path d="${d}" fill="${l.fill}" opacity="${l.op}"/>`;
  }
  return wrap(W, H, defs, body);
}

export function waves(p, r, W = 1200, H = 900) {
  const defs = `<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${p[0]}"/><stop offset="1" stop-color="${p[1]}"/></linearGradient>`;
  let body = `<rect width="${W}" height="${H}" fill="url(#bg)"/>`;
  body += `<circle cx="${f(W * (0.2 + r() * 0.6))}" cy="${f(H * 0.22)}" r="${f(H * 0.08)}" fill="${p[4]}" opacity=".9"/>`;
  const colors = [p[2], p[3], p[2], p[4], p[3], p[2]];
  for (let i = 0; i < 6; i++) {
    const base = H * (0.42 + i * 0.1);
    const amp = H * (0.03 + r() * 0.04);
    const freq = ((1.2 + r() * 1.6) * Math.PI * 2) / W;
    const phase = r() * Math.PI * 2;
    let d = `M0 ${H}`;
    for (let x = 0; x <= W; x += 20) d += ` L${x} ${f(base + amp * Math.sin(x * freq + phase))}`;
    d += ` L${W} ${H} Z`;
    body += `<path d="${d}" fill="${colors[i]}" opacity="${f(0.3 + i * 0.12)}"/>`;
  }
  return wrap(W, H, defs, body);
}

export function aurora(p, r, W = 1200, H = 900) {
  const defs = `<filter id="blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${f(Math.min(W, H) * 0.09)}"/></filter>`;
  let body = `<rect width="${W}" height="${H}" fill="#07061a"/>`;
  for (let i = 0; i < 90; i++) {
    body += `<circle cx="${f(r() * W)}" cy="${f(r() * H * 0.7)}" r="${f(0.6 + r() * 1.6)}" fill="#fff" opacity="${f(0.25 + r() * 0.7)}"/>`;
  }
  body += '<g filter="url(#blur)">';
  for (let i = 0; i < 5; i++) {
    body += `<ellipse cx="${f(r() * W)}" cy="${f(H * (0.2 + r() * 0.45))}" rx="${f(W * (0.15 + r() * 0.2))}" ry="${f(H * (0.1 + r() * 0.15))}" fill="${p[1 + (i % 4)]}" opacity=".8"/>`;
  }
  body += '</g>';
  let d = `M0 ${H} L0 ${f(H * 0.86)}`;
  for (let x = 0; x <= W; x += 40) d += ` L${x} ${f(H * (0.84 + Math.sin(x / 140) * 0.025 + r() * 0.02))}`;
  body += `<path d="${d} L${W} ${H} Z" fill="#03020a"/>`;
  return wrap(W, H, defs, body);
}

export function bauhaus(p, r, W = 1200, H = 900) {
  const tile = 300;
  const cols = Math.ceil(W / tile);
  const rows = Math.ceil(H / tile);
  let body = '';
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const x = col * tile;
      const y = row * tile;
      const bgIdx = Math.floor(r() * p.length);
      let fgIdx = Math.floor(r() * p.length);
      if (fgIdx === bgIdx) fgIdx = (fgIdx + 1 + Math.floor(r() * (p.length - 1))) % p.length;
      const bg = p[bgIdx];
      const fg = p[fgIdx];
      const cx = x + tile / 2;
      const cy = y + tile / 2;
      const rot = Math.floor(r() * 4) * 90;
      body += `<rect x="${x}" y="${y}" width="${tile}" height="${tile}" fill="${bg}"/>`;
      const kind = Math.floor(r() * 6);
      const t = `transform="rotate(${rot} ${cx} ${cy})"`;
      if (kind === 0) body += `<circle cx="${cx}" cy="${cy}" r="105" fill="${fg}"/>`;
      else if (kind === 1) body += `<path d="M${x} ${cy} A150 150 0 0 1 ${x + tile} ${cy} Z" fill="${fg}" ${t}/>`;
      else if (kind === 2) body += `<path d="M${x} ${y} L${x + tile} ${y} A${tile} ${tile} 0 0 1 ${x} ${y + tile} Z" fill="${fg}" ${t}/>`;
      else if (kind === 3) body += `<path d="M${x} ${y + tile} L${cx} ${y} L${x + tile} ${y + tile} Z" fill="${fg}" ${t}/>`;
      else if (kind === 4) body += `<circle cx="${cx}" cy="${cy}" r="90" fill="none" stroke="${fg}" stroke-width="38"/>`;
      else {
        body += `<rect x="${x + 40}" y="${y + 40}" width="${tile - 80}" height="${tile - 80}" rx="18" fill="${fg}"/>`;
        body += `<circle cx="${cx}" cy="${cy}" r="48" fill="${bg}"/>`;
      }
    }
  }
  return wrap(W, H, '', body);
}

export function retroSun(p, r, W = 1200, H = 900) {
  const horizon = H * 0.64;
  const cx = W / 2;
  const sunR = H * 0.27;
  const sunCy = horizon - sunR * 0.35;
  let stripes = '';
  for (let i = 0; i < 6; i++) {
    const y = sunCy + i * sunR * 0.17;
    stripes += `<rect x="0" y="${f(y)}" width="${W}" height="${f(4 + i * 4)}" fill="#000"/>`;
  }
  const defs = `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p[0]}"/><stop offset="1" stop-color="${p[1]}"/></linearGradient>
<linearGradient id="sun" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p[4]}"/><stop offset=".5" stop-color="${p[3]}"/><stop offset="1" stop-color="${p[2]}"/></linearGradient>
<mask id="cut"><rect width="${W}" height="${H}" fill="#fff"/>${stripes}</mask>`;
  let body = `<rect width="${W}" height="${H}" fill="url(#sky)"/>`;
  for (let i = 0; i < 40; i++) {
    body += `<circle cx="${f(r() * W)}" cy="${f(r() * horizon * 0.6)}" r="${f(0.8 + r() * 1.4)}" fill="#fff" opacity="${f(0.3 + r() * 0.6)}"/>`;
  }
  body += `<circle cx="${cx}" cy="${f(sunCy)}" r="${f(sunR)}" fill="url(#sun)" mask="url(#cut)"/>`;
  body += `<rect x="0" y="${f(horizon)}" width="${W}" height="${f(H - horizon)}" fill="${p[0]}"/>`;
  let grid = '';
  for (let i = -12; i <= 12; i++) {
    grid += `<line x1="${f(cx + i * 30)}" y1="${f(horizon)}" x2="${f(cx + i * 240)}" y2="${H}"/>`;
  }
  for (let i = 1; i < 9; i++) {
    const y = horizon + (H - horizon) * Math.pow(i / 9, 1.8);
    grid += `<line x1="0" y1="${f(y)}" x2="${W}" y2="${f(y)}"/>`;
  }
  body += `<g stroke="${p[2]}" stroke-width="2" opacity=".7">${grid}</g>`;
  body += `<rect x="0" y="${f(horizon - 2)}" width="${W}" height="4" fill="${p[3]}" opacity=".9"/>`;
  return wrap(W, H, defs, body);
}

export function marbleAvatar(p, r, S = 240) {
  const defs = `<filter id="b" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${f(S * 0.09)}"/></filter>`;
  let body = `<rect width="${S}" height="${S}" fill="${p[1]}"/><g filter="url(#b)">`;
  for (let i = 0; i < 4; i++) {
    body += `<circle cx="${f(r() * S)}" cy="${f(r() * S)}" r="${f(S * (0.25 + r() * 0.25))}" fill="${p[2 + (i % 3)]}" opacity=".95"/>`;
  }
  body += '</g>';
  return wrap(S, S, defs, body);
}

export const GENERATORS = { mountains, waves, aurora, bauhaus, retroSun };
