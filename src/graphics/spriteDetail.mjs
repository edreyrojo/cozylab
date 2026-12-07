// Escalado 2x con detalle para los sprites de objeto.
//
// 1. Scale2x suaviza esquinas y diagonales sin difuminar: cada píxel se
//    convierte en 2x2 y las esquinas se redondean usando los vecinos.
// 2. Un bisel de 1 píxel ilumina el borde superior/izquierdo y oscurece el
//    inferior/derecho, dejando el contorno oscuro intacto.
//
// El resultado se dibuja a 1x, así que los objetos conservan su tamaño en el
// mundo pero ganan detalle gracias al canvas interno 2x.

const HILITE = {
  w: '1', c: '2', b: '3', m: 'h', t: '2', y: '2', p: '3', r: '2', g: '1', E: '1', e: '1'
};

const SHADE = {
  w: '4', c: '4', b: '5', m: '6', t: '7', y: 'x', p: 'q', r: '8', g: '5', E: '9', e: '9'
};

// Segundo tono de sombra: crea una banda suave antes del borde oscuro y da
// volumen sin ensuciar la silueta.
const SOFT = {
  w: 'a', c: 'd', b: 'f', m: 'i', t: 'j', y: 'l', p: 'n',
  r: 'o', g: 's', E: 'u', e: 'v', M: 'z', B: 'A', T: 'C'
};

// Brillo puntual en cristal y metal.
const GLINT = ['g', 'b', 'E', 'e'];

export function detailScale2(rows) {
  const h = rows.length;
  const w = Math.max(...rows.map(r => r.length));
  const src = Array.from({ length: h }, (_, y) =>
    Array.from({ length: w }, (_, x) => rows[y]?.[x] ?? '.')
  );
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h) ? '.' : src[y][x];

  const out = Array.from({ length: h * 2 }, () => Array(w * 2).fill('.'));

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = at(x, y);
      const up = at(x, y - 1);
      const right = at(x + 1, y);
      const left = at(x - 1, y);
      const down = at(x, y + 1);

      let e0 = p, e1 = p, e2 = p, e3 = p;
      if (left === up && left !== down && up !== right) e0 = up;
      if (up === right && up !== left && right !== down) e1 = right;
      if (down === left && down !== right && left !== up) e2 = left;
      if (right === down && right !== up && down !== left) e3 = down;

      out[y * 2][x * 2] = e0;
      out[y * 2][x * 2 + 1] = e1;
      out[y * 2 + 1][x * 2] = e2;
      out[y * 2 + 1][x * 2 + 1] = e3;
    }
  }

  const height = out.length;
  const width = out[0].length;
  const get = (x, y) => (x < 0 || y < 0 || x >= width || y >= height) ? '.' : out[y][x];
  const res = out.map(row => row.slice());

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const c = out[y][x];
      if (c === '.' || c === 'k') continue;

      const up = get(x, y - 1);
      const left = get(x - 1, y);
      const down = get(x, y + 1);
      const right = get(x + 1, y);
      const upOpen = up === '.' || up === 'k';
      const leftOpen = left === '.' || left === 'k';
      const downOpen = down === '.' || down === 'k';
      const rightOpen = right === '.' || right === 'k';

      if (HILITE[c] && (upOpen || leftOpen)) res[y][x] = HILITE[c];
      else if (SHADE[c] && (downOpen || rightOpen)) res[y][x] = SHADE[c];
    }
  }

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const c = res[y][x];
      const shade = SHADE[c];
      if (!SOFT[c] || !shade) continue;
      const down = res[y + 1]?.[x];
      const right = res[y]?.[x + 1];
      if (down === shade || right === shade) res[y][x] = SOFT[c];
    }
  }

  for (const material of GLINT) {
    let best = null;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (out[y][x] !== material) continue;
        const score = x + y * 1.15;
        if (!best || score < best.score) best = { x, y, score };
      }
    }
    if (!best) continue;
    if (out[best.y][best.x] === material) res[best.y][best.x] = '1';
    if (best.x + 1 < width && out[best.y][best.x + 1] === material) res[best.y][best.x + 1] = '1';
  }

  return res.map(row => row.join(''));
}
