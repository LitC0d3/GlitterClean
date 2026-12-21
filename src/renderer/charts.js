// Gráficos SVG ligeros: anillo, medidor, treemap y línea.
const Charts = {
  donut(pct, { size = 160, stroke = 18, label = '', sub = '' } = {}) {
    const r = (size - stroke) / 2, c = 2 * Math.PI * r, used = Math.max(0, Math.min(1, pct)) * c;
    return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
      <defs><linearGradient id="dg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7c3aed"/><stop offset=".55" stop-color="#c026d3"/><stop offset="1" stop-color="#e879f9"/></linearGradient></defs>
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="#3b82f6" stroke-opacity=".9" stroke-width="${stroke}"/>
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="url(#dg)" stroke-width="${stroke}" stroke-dasharray="${used} ${c}" transform="rotate(-90 ${size / 2} ${size / 2})" style="transition:stroke-dasharray .8s ease"/>
      <circle cx="${size / 2}" cy="${size / 2}" r="${r - stroke / 2 - 4}" fill="#0a0f24"/>
      <text x="50%" y="47%" text-anchor="middle" fill="#fff" font-size="${size * 0.19}" font-weight="500">${label}</text>
      <text x="50%" y="63%" text-anchor="middle" fill="#8f97c2" font-size="${size * 0.09}">${sub}</text>
    </svg>`;
  },
  ring(pct, { size = 220, stroke = 16 } = {}) {
    const r = (size - stroke) / 2, c = 2 * Math.PI * r, v = Math.max(0, Math.min(1, pct)) * c;
    return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
      <defs><linearGradient id="rg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#34d399"/><stop offset=".5" stop-color="#8b5cf6"/><stop offset="1" stop-color="#e879f9"/></linearGradient></defs>
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="rgba(255,255,255,.06)" stroke-width="${stroke}"/>
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="url(#rg)" stroke-linecap="round" stroke-width="${stroke}" stroke-dasharray="${v} ${c}" transform="rotate(-90 ${size / 2} ${size / 2})" style="transition:stroke-dasharray .8s ease"/>
    </svg>`;
  },
  gauge(score) {
    const W = 260, H = 150, cx = 130, cy = 130, r = 105, sw = 14;
    const pt = (a, rr = r) => [cx + rr * Math.cos(a), cy + rr * Math.sin(a)];
    const arc = (a0, a1, color) => { const [x0, y0] = pt(a0), [x1, y1] = pt(a1); return `<path d="M${x0} ${y0} A${r} ${r} 0 0 1 ${x1} ${y1}" stroke="${color}" stroke-width="${sw}" fill="none" stroke-linecap="butt"/>`; };
    const cols = ['#22c55e', '#4ade80', '#a3e635', '#facc15', '#fbbf24', '#fb923c', '#f97316', '#ef4444', '#be123c'];
    let segs = '';
    const n = cols.length;
    for (let i = 0; i < n; i++) { const a0 = Math.PI + (i / n) * Math.PI + 0.01, a1 = Math.PI + ((i + 1) / n) * Math.PI - 0.01; segs += arc(a0, a1, cols[i]); }
    // La aguja apunta al nivel de "uso/riesgo": puntuación alta = aguja hacia la izquierda (verde)
    const a = Math.PI + (1 - score / 100) * Math.PI;
    const [nx, ny] = pt(a, r - 26);
    return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${segs}
      <line x1="${cx + (nx - cx) * 0.55}" y1="${cy + (ny - cy) * 0.55}" x2="${nx}" y2="${ny}" stroke="#e5e7ff" stroke-width="3" stroke-linecap="round"/>
      <circle cx="${nx}" cy="${ny}" r="3" fill="#fff"/></svg>`;
  },
  // Paleta compartida (mismo color para una carpeta en el radial, el mapa y la lista)
  HUES: [262, 292, 224, 326, 192, 246, 344, 206, 276, 170],
  color(i, level = 0, alpha = 1) {
    if (i < 0) return `hsla(232, 22%, ${28 + level * 6}%, ${alpha})`;
    const h = this.HUES[i % this.HUES.length];
    return `hsla(${h}, ${78 - level * 8}%, ${58 + level * 8}%, ${alpha})`;
  },
  // Agrupa hijos muy pequeños en "Otros" para que el gráfico sea legible.
  visibleKids(node, minFrac = 0.012, max = 14) {
    const kids = (node.children || []).filter((c) => c.size > 0).sort((a, b) => b.size - a.size);
    const keep = [], rest = [];
    for (const k of kids) (!k.other && keep.length < max && k.size / node.size >= minFrac ? keep : rest).push(k);
    const restSize = rest.reduce((a, b) => a + b.size, 0);
    if (restSize > 0) keep.push({ name: 'Otros', path: node.path, size: restSize, other: true });
    return keep;
  },
  // Gráfico radial (sunburst) de hasta 3 niveles.
  sunburst(node, { size = 440, rings = 3 } = {}) {
    const c = size / 2, R = c - 6, r0 = R * 0.36, rw = (R - r0) / rings;
    const arc = (a0, a1, ri, ro) => {
      const large = a1 - a0 > Math.PI ? 1 : 0;
      const p = (a, r) => `${(c + r * Math.sin(a)).toFixed(2)} ${(c - r * Math.cos(a)).toFixed(2)}`;
      if (a1 - a0 >= Math.PI * 2 - 1e-4) a1 = a0 + Math.PI * 2 - 1e-4;
      return `M${p(a0, ro)} A${ro} ${ro} 0 ${large} 1 ${p(a1, ro)} L${p(a1, ri)} A${ri} ${ri} 0 ${large} 0 ${p(a0, ri)}Z`;
    };
    const segs = [];
    const walk = (n, a0, a1, level, colorIdx) => {
      if (level >= rings || !n.children) return;
      const kids = this.visibleKids(n, level === 0 ? 0.012 : 0.02);
      let a = a0;
      kids.forEach((k, i) => {
        const span = ((a1 - a0) * k.size) / n.size;
        const ci = level === 0 ? (k.other ? -1 : i) : colorIdx;
        if (span > 0.004) {
          const gap = Math.min(0.012, span * 0.15);
          segs.push(`<path class="sb-seg" d="${arc(a + gap / 2, a + span - gap / 2, r0 + level * rw + 1.5, r0 + (level + 1) * rw - 1.5)}" fill="${this.color(k.other ? -1 : ci, level)}" data-name="${esc(k.name)}" data-size="${k.size}" data-path="${esc(k.path)}" data-other="${k.other ? 1 : ''}" data-drill="${k.children && k.children.length && !k.other ? 1 : ''}"><title>${esc(k.path)} · ${fmt(k.size)}</title></path>`);
          if (!k.other) walk(k, a, a + span, level + 1, ci);
        }
        a += span;
      });
    };
    walk(node, 0, Math.PI * 2, 0, 0);
    return `<svg class="sunburst" viewBox="0 0 ${size} ${size}" width="100%" style="max-width:${size}px">
      <defs><radialGradient id="sbc"><stop offset="0" stop-color="#1a2150"/><stop offset="1" stop-color="#0c1130"/></radialGradient></defs>
      ${segs.join('')}
      <circle class="sb-center" cx="${c}" cy="${c}" r="${r0 - 6}" fill="url(#sbc)" stroke="#263066"/>
      <text class="sb-t1" x="${c}" y="${c - 8}" text-anchor="middle" fill="#fff" font-size="${size * 0.06}" font-weight="600">${fmt(node.size)}</text>
      <text class="sb-t2" x="${c}" y="${c + 16}" text-anchor="middle" fill="#8f97c2" font-size="${size * 0.032}">${esc((node.name || '').slice(0, 22))}</text>
      <text class="sb-t3" x="${c}" y="${c + 36}" text-anchor="middle" fill="#5d6594" font-size="${size * 0.027}">${node.files ? node.files.toLocaleString('es') + ' archivos' : ''}</text>
    </svg>`;
  },
  // Treemap "squarified" anidado (2 niveles) con colores de la paleta compartida.
  treemap(el, nodes, opts = {}) {
    const { onClick, nested = true, parentSize } = opts;
    const W = el.clientWidth, H = el.clientHeight;
    // Volver a calcular el mapa cuando cambia el tamaño de la ventana o del panel.
    el.__tm = { nodes, opts, W, H };
    if (!el.__ro && window.ResizeObserver) {
      el.__ro = new ResizeObserver(() => {
        const t = el.__tm; if (!t || !el.isConnected) return;
        if (el.clientWidth === t.W && el.clientHeight === t.H) return;
        cancelAnimationFrame(el.__raf);
        el.__raf = requestAnimationFrame(() => this.treemap(el, t.nodes, t.opts));
      });
      el.__ro.observe(el);
    }
    el.innerHTML = '';
    const items = nodes.filter((n) => n.size > 0);
    const total = items.reduce((a, b) => a + b.size, 0);
    if (!total || !W) return;
    const layout = (list, x, y, w, h) => {
      const out = [];
      const sum = list.reduce((a, b) => a + b.size, 0);
      const scale = (w * h) / sum;
      const sq = (lst, x, y, w, h) => {
        if (!lst.length) return;
        if (lst.length === 1) { out.push({ n: lst[0], x, y, w, h }); return; }
        const short = Math.min(w, h);
        let row = [], best = Infinity, i = 0;
        const worst = (r) => { const s = r.reduce((a, b) => a + b.size * scale, 0); const mx = Math.max(...r.map((q) => q.size * scale)), mn = Math.min(...r.map((q) => q.size * scale)); return Math.max((short * short * mx) / (s * s), (s * s) / (short * short * mn)); };
        while (i < lst.length) { const cand = [...row, lst[i]]; const w2 = worst(cand); if (w2 <= best) { row = cand; best = w2; i++; } else break; }
        const s = row.reduce((a, b) => a + b.size * scale, 0);
        if (w >= h) { const rw = s / h; let yy = y; for (const q of row) { const hh = (q.size * scale) / rw; out.push({ n: q, x, y: yy, w: rw, h: hh }); yy += hh; } sq(lst.slice(row.length), x + rw, y, w - rw, h); }
        else { const rh = s / w; let xx = x; for (const q of row) { const ww = (q.size * scale) / rh; out.push({ n: q, x: xx, y, w: ww, h: rh }); xx += ww; } sq(lst.slice(row.length), x, y + rh, w, h - rh); }
      };
      sq([...list].sort((a, b) => b.size - a.size), x, y, w, h);
      return out;
    };
    const ref = parentSize || total;
    let ci = 0;
    for (const r of layout(items, 0, 0, W, H)) {
      const idx = r.n.other ? -1 : ci++;
      const d = document.createElement('div');
      d.className = 'tm' + (r.n.other ? ' other' : '');
      Object.assign(d.style, { left: r.x + 'px', top: r.y + 'px', width: Math.max(0, r.w) + 'px', height: Math.max(0, r.h) + 'px', background: `linear-gradient(150deg, ${this.color(idx, 0, 0.95)}, ${this.color(idx, 1, 0.75)})` });
      d.title = `${r.n.path || r.n.name}\n${fmt(r.n.size)}`;
      const showLabel = r.w > 64 && r.h > 40;
      if (showLabel) d.innerHTML = `<div class="tm-h"><span class="n">${esc(r.n.name)}</span><span class="s">${fmt(r.n.size)} · ${Math.round((r.n.size / ref) * 100)}%</span></div>`;
      // Segundo nivel dentro de bloques grandes
      // Saltar cadenas de una sola carpeta (p. ej. Users › nombre) para mostrar contenido útil.
      let src = r.n; const chain = [r.n.path];
      while (nested && !src.other && src.children) { const v = this.visibleKids(src, 0.04, 8); if (v.length === 1 && !v[0].other && v[0].children) { src = v[0]; chain.push(src.path); } else break; }
      if (showLabel && src !== r.n) d.querySelector('.n').textContent = r.n.name + ' › ' + chain.slice(1).map((p) => p.split('\\').pop()).join(' › ');
      const kids = nested && !src.other && src.children ? this.visibleKids(src, 0.04, 8) : [];
      if (kids.length > 1 && r.w > 150 && r.h > 110) {
        const inner = document.createElement('div');
        inner.className = 'tm-inner';
        d.appendChild(inner);
        const iw = r.w - 12, ih = r.h - 44;
        for (const q of layout(kids, 0, 0, iw, ih)) {
          const s = document.createElement('div');
          s.className = 'tm-sub';
          Object.assign(s.style, { left: q.x + 'px', top: q.y + 'px', width: Math.max(0, q.w) + 'px', height: Math.max(0, q.h) + 'px' });
          s.title = `${q.n.path}\n${fmt(q.n.size)}`;
          if (q.w > 60 && q.h > 30) s.innerHTML = `<span class="n">${esc(q.n.name)}</span><span class="s">${fmt(q.n.size)}</span>`;
          if (onClick && !q.n.other) s.onclick = (e) => { e.stopPropagation(); onClick(q.n, chain.concat(q.n.path)); };
          inner.appendChild(s);
        }
      }
      if (onClick) d.onclick = () => onClick(r.n, src !== r.n ? chain : null);
      el.appendChild(d);
    }
  },
  line(series, { height = 220, unit = (v) => fmt(v) } = {}) {
    const W = 900, H = height, pad = { l: 64, r: 16, t: 14, b: 26 };
    const all = series.flatMap((s) => s.points);
    if (all.length < 2) return '<div class="empty small">Aún no hay suficientes datos. GlitterClean registra el uso cada hora mientras está abierto.</div>';
    const xs = all.map((p) => p.x), ys = all.map((p) => p.y);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys) * 0.98, y1 = Math.max(...ys) * 1.02;
    const X = (x) => pad.l + ((x - x0) / Math.max(1, x1 - x0)) * (W - pad.l - pad.r);
    const Y = (y) => pad.t + (1 - (y - y0) / Math.max(1, y1 - y0)) * (H - pad.t - pad.b);
    const colors = ['#a78bfa', '#38bdf8', '#34d399', '#f472b6', '#facc15'];
    let g = '';
    for (let i = 0; i <= 4; i++) { const v = y0 + ((y1 - y0) * i) / 4; g += `<line x1="${pad.l}" x2="${W - pad.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="#1c2550"/><text x="${pad.l - 8}" y="${Y(v) + 4}" text-anchor="end" fill="#5d6594" font-size="11">${unit(v)}</text>`; }
    const dates = [x0, (x0 + x1) / 2, x1].map((x) => `<text x="${X(x)}" y="${H - 6}" text-anchor="middle" fill="#5d6594" font-size="11">${new Date(x).toLocaleDateString('es', { day: '2-digit', month: 'short' })}</text>`).join('');
    const paths = series.map((s, i) => { const d = s.points.map((p, j) => `${j ? 'L' : 'M'}${X(p.x).toFixed(1)} ${Y(p.y).toFixed(1)}`).join(' '); return `<path d="${d}" fill="none" stroke="${colors[i % colors.length]}" stroke-width="2.2"/>`; }).join('');
    const legend = series.map((s, i) => `<span class="row small" style="gap:6px"><i style="width:10px;height:10px;border-radius:3px;background:${colors[i % colors.length]}"></i>${esc(s.name)}</span>`).join('');
    return `<svg class="chart-line" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${g}${dates}${paths}</svg><div class="row wrap" style="gap:16px;margin-top:6px">${legend}</div>`;
  },
};
