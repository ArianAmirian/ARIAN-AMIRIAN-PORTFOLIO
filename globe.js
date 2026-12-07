// =========================================================
// GLOB-INTRO: jordglob som styrs av scroll
// Start: Sverige inzoomat över hela skärmen.
// Scroll: globen snurrar, zoomar ut, glider neråt och tonas bort.
// =========================================================
(function () {
  const section = document.getElementById('globe');
  const canvas = document.getElementById('globeCanvas');
  const layer = document.getElementById('globeLayer');
  const caption = document.getElementById('globeCaption');
  if (!section || !canvas || !layer) return;
  // Om kartbiblioteken inte laddade: göm globen så att bilden syns direkt
  if (!window.d3 || !d3.geoOrthographic) { layer.style.display = 'none'; return; }

  const ctx = canvas.getContext('2d');
  const GOTEBORG = [11.97, 57.71];
  const COLORS = {
    ocean: '#1f3a5c',
    land: '#2f6f68',
    border: 'rgba(234, 230, 218, .28)',
    sweden: '#c9a227',
    swedenEdge: '#f4f1e9',
    graticule: 'rgba(245, 243, 238, .08)',
    outline: 'rgba(245, 243, 238, .18)',
    glow: 'rgba(201, 162, 39, .18)'
  };

  const projection = d3.geoOrthographic().precision(0.4);
  const path = d3.geoPath(projection, ctx);
  const graticule = d3.geoGraticule10();
  const sphere = { type: 'Sphere' };

  let land = null, borders = null, sweden = null;
  let width = 0, height = 0;
  let start = { scale: 1, translate: [0, 0], center: [17, 62] };
  let needsDraw = true;

  // ---------- hjälpfunktioner ----------
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeInOut = t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const smoothstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  // Hur långt man har scrollat genom intro-sektionen (0 → 1)
  function progress() {
    const rect = section.getBoundingClientRect();
    const distance = section.offsetHeight - window.innerHeight;
    return distance > 0 ? clamp(-rect.top / distance, 0, 1) : 0;
  }

  // Räkna ut zoom så att Sverige fyller skärmen
  function fitSweden() {
    if (!sweden) {
      start = { scale: Math.min(width, height) * 3, translate: [width / 2, height / 2], center: [17, 62] };
      return;
    }
    const center = d3.geoCentroid(sweden);
    projection.rotate([-center[0], -center[1], 0]);
    const pad = Math.min(width, height) * 0.04;
    projection.fitExtent([[pad, pad], [width - pad, height - pad]], sweden);
    start = { scale: projection.scale(), translate: projection.translate().slice(), center };
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    fitSweden();
    needsDraw = true;
  }

  // ---------- rita en bildruta ----------
  function draw() {
    const p = progress();
    // Olika faser över scrollen: zooma ut först, snurra mer och mer, sen glid ner och tona bort
    const zoom = easeInOut(clamp(p / 0.6, 0, 1));
    const spinT = clamp((p - 0.1) / 0.9, 0, 1);

    const endScale = Math.min(width, height) * 0.36;
    const scale = start.scale * Math.pow(endScale / start.scale, zoom); // exponentiellt = jämn känsla
    const lambda = -start.center[0] - 320 * spinT * spinT;
    const phi = -start.center[1] + (start.center[1] - 22) * zoom;
    const tx = lerp(start.translate[0], width / 2, zoom);
    const ty = lerp(start.translate[1], height / 2, zoom) + height * 0.5 * smoothstep(0.45, 1, p);
    const alpha = 1 - smoothstep(0.65, 1, p);

    projection.scale(scale).translate([tx, ty]).rotate([lambda, phi, 0]);

    ctx.clearRect(0, 0, width, height);
    caption.style.opacity = 1 - smoothstep(0, 0.18, p);
    // Den mörka bakgrunden tonas bort så att bilden och namnet kommer fram under globen
    layer.style.setProperty('--veil', (1 - smoothstep(0.55, 0.95, p)).toFixed(3));
    if (alpha <= 0.001) return;

    ctx.save();
    ctx.globalAlpha = alpha;

    // Glöd runt globen
    const glow = ctx.createRadialGradient(tx, ty, scale * 0.9, tx, ty, scale * 1.25);
    glow.addColorStop(0, COLORS.glow);
    glow.addColorStop(1, 'rgba(201, 162, 39, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(tx, ty, scale * 1.25, 0, Math.PI * 2);
    ctx.fill();

    // Hav
    ctx.beginPath(); path(sphere);
    ctx.fillStyle = COLORS.ocean; ctx.fill();

    // Gradnät
    ctx.beginPath(); path(graticule);
    ctx.strokeStyle = COLORS.graticule; ctx.lineWidth = 1; ctx.stroke();

    if (land) {
      ctx.beginPath(); path(land);
      ctx.fillStyle = COLORS.land; ctx.fill();

      ctx.beginPath(); path(borders);
      ctx.strokeStyle = COLORS.border; ctx.lineWidth = 0.8; ctx.stroke();

      ctx.beginPath(); path(sweden);
      ctx.fillStyle = COLORS.sweden; ctx.fill();
      ctx.strokeStyle = COLORS.swedenEdge; ctx.lineWidth = 1.2; ctx.stroke();
    }

    // Prick för Göteborg (bara när den syns på framsidan av globen)
    const rot = projection.rotate();
    const visible = d3.geoDistance(GOTEBORG, [-rot[0], -rot[1]]) < Math.PI / 2 - 0.05;
    const dotAlpha = 1 - smoothstep(0.15, 0.45, p);
    if (visible && dotAlpha > 0) {
      const [gx, gy] = projection(GOTEBORG);
      ctx.globalAlpha = alpha * dotAlpha;
      ctx.beginPath(); ctx.arc(gx, gy, 14, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(244, 241, 233, .7)'; ctx.lineWidth = 2; ctx.stroke();
      ctx.beginPath(); ctx.arc(gx, gy, 6, 0, Math.PI * 2);
      ctx.fillStyle = '#101f33'; ctx.fill();
      ctx.strokeStyle = '#f4f1e9'; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.globalAlpha = alpha;
    }

    // Kontur
    ctx.beginPath(); path(sphere);
    ctx.strokeStyle = COLORS.outline; ctx.lineWidth = 1.5; ctx.stroke();

    ctx.restore();
  }

  // ---------- loop: rita bara när något ändrats ----------
  function tick() {
    if (needsDraw) { needsDraw = false; draw(); }
    requestAnimationFrame(tick);
  }

  window.addEventListener('scroll', () => { needsDraw = true; }, { passive: true });
  window.addEventListener('resize', resize);
  resize();
  requestAnimationFrame(tick);

  // ---------- ladda världskartan ----------
  fetch('https://cdn.jsdelivr.net/npm/world-atlas@2/countries-50m.json')
    .then(res => res.json())
    .then(world => {
      land = topojson.feature(world, world.objects.land);
      borders = topojson.mesh(world, world.objects.countries, (a, b) => a !== b);
      sweden = topojson.feature(world, world.objects.countries).features
        .find(f => String(f.id) === '752');
      fitSweden();
      needsDraw = true;
    })
    .catch(() => { /* utan karta visas bara själva globen */ });
})();
