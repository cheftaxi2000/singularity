// A photo-real Earth without any library. One shader traces the ground, the clouds and the air for every pixel.
// Pictures: NASA Blue Marble and Black Marble. Borders and country centres: Natural Earth.
function makeGlobe({ onPick, onError }) {
  const RAD = Math.PI / 180, FONT = '"Helvetica Neue",Helvetica,Arial,sans-serif', calm = matchMedia('(prefers-reduced-motion: reduce)');
  const el = document.createElement('div'), ground = document.createElement('canvas'), top = document.createElement('canvas');
  el.className = 'stage'; ground.setAttribute('aria-hidden', 'true'); top.id = 'globe'; top.tabIndex = 0; top.setAttribute('role', 'application'); el.append(ground, top);
  const gl = ground.getContext('webgl2', { antialias: false, powerPreference: 'high-performance' }), g = top.getContext('2d');
  if (!gl) return null;

  const vert = `#version 300 es
  void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}`;
  const frag = `#version 300 es
  precision highp float;precision highp int;precision highp sampler2D;
  out vec4 O;uniform vec2 mid;uniform float px;uniform vec3 eye,R,U,F,sun;uniform float clouds,fade,snow,haze;uniform vec2 texel;uniform vec3 slot[16],lamp[16];
  uniform sampler2D day,aux,sky,tiles,lamps;
  const float PI=3.14159265,HR=.0058,HM=.0022,TOP=1.045;
  const vec3 BR=vec3(.050,.117,.285)/HR;const float BM=.022/HM;
  float hash(vec3 p){p=fract(p*.3183099+vec3(.1,.17,.13));p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
  // how much air lies between a point and space, looking in a direction with cosine mu
  float mass(float r,float mu,float H){
    float c=sqrt(.5*PI*r/H),up=exp(-(r-1.)/H)*c/((c-1.)*abs(mu)+1.);
    if(mu>=0.)return up;
    float low=r*sqrt(max(0.,1.-mu*mu));
    return 2.*exp(-(low-1.)/H)*sqrt(.5*PI*low/H)-up;}
  vec3 lightAt(vec3 p){
    float r=length(p),mu=dot(p,sun)/r,low=mu<0.?r*sqrt(1.-mu*mu):2.,open=smoothstep(.9965,1.0015,low);
    if(open<=0.)return vec3(0.);
    return open*exp(-(BR*HR*mass(r,mu,HR)+BM*HM*1.1*mass(r,mu,HM)));}
  vec3 stars(vec3 d){
    vec3 c=vec3(0.);
    for(int i=0;i<2;i++){float s=i==0?70.:150.;vec3 q=d*s,id=floor(q),f=fract(q)-.5;float n=hash(id);
      if(n>.985){float b=(n-.985)/.015;vec3 o=(vec3(hash(id+3.),hash(id+7.),hash(id+11.))-.5)*.6;float w=max(.05,px*s*1.1);
        c+=mix(vec3(.75,.85,1.),vec3(1.,.88,.72),hash(id+5.))*b*b*.8*smoothstep(w,0.,length(f-o));}}
    return c;}
  void main(){
    vec2 q=(gl_FragCoord.xy-mid)*px;vec3 d=normalize(F+q.x*R+q.y*U);
    float b=dot(eye,d),near2=dot(eye,eye)-b*b,disc=1.-near2,aa=fwidth(near2),land=smoothstep(-aa,aa,disc),t=disc>0.?-b-sqrt(disc):-b;
    vec3 n=normalize(eye+d*t);
    vec2 uv=vec2(atan(-n.z,n.x)/(2.*PI)+.5,.5-asin(clamp(n.y,-1.,1.))/PI);
    float u2=fract(uv.x+.5);vec2 gx=dFdx(uv),gy=dFdy(uv);float ax=dFdx(u2),ay=dFdy(u2);
    if(abs(ax)<abs(gx.x))gx.x=ax;if(abs(ay)<abs(gy.x))gy.x=ay;
    vec3 col=stars(d)*(1.-land);
    if(land>0.){
      vec3 E=normalize(vec3(n.z,0.,-n.x)+1e-6),N=cross(n,E);
      vec3 k=textureGrad(aux,uv,gx,gy).rgb,s=textureGrad(day,uv,gx,gy).rgb;vec2 air=textureGrad(sky,uv,gx,gy).rg;
      // sharp patches while close
      vec2 T=uv*vec2(16.,8.),ij=floor(T),big=vec2(16384.,8192.);ivec2 c4=ivec2(ij)&3;vec3 S=slot[c4.x+4*c4.y],Q=lamp[c4.x+4*c4.y];vec2 seat=(vec2(c4)+clamp(T-ij,.0006,.9994))/4.;
      float foot=max(length(gx*big),length(gy*big)),close=smoothstep(2.6,1.3,foot);
      if(S.z*close>0.&&S.x==ij.x&&S.y==ij.y)s=mix(s,textureLod(tiles,seat,0.).rgb,S.z*close);
      if(Q.z*close>0.&&Q.x==ij.x&&Q.y==ij.y)k.r=mix(k.r,textureLod(lamps,seat,0.).r,Q.z*close);
      float lum=dot(s,vec3(.3,.6,.1)),sn=air.g*snow;
      s=mix(s,vec3(.84,.87,.92)*(.62+.38*smoothstep(.04,.34,lum)),sn);
      vec3 soil=pow(s,vec3(2.2));
      float water=smoothstep(.35,.75,k.g);
      float he=textureGrad(aux,uv+vec2(texel.x,0.),gx,gy).b-textureGrad(aux,uv-vec2(texel.x,0.),gx,gy).b;
      float hn=textureGrad(aux,uv-vec2(0.,texel.y),gx,gy).b-textureGrad(aux,uv+vec2(0.,texel.y),gx,gy).b;
      vec3 bn=normalize(n-(1.-water)*mix(2.4,.8,close)*(he*E+hn*N));
      float m0=dot(n,sun),mu=dot(bn,sun);vec3 L=lightAt(n*1.0005);
      vec2 off=vec2(dot(sun,E)/(2.*PI*max(.2,length(n.xz))),-dot(sun,N)/PI);
      float c=air.r*clouds,cs=textureGrad(sky,uv+off*.0045/max(.25,m0+.1),gx,gy).r*clouds;
      float cover=smoothstep(.10,.85,c),shade=smoothstep(.15,.95,cs);
      vec3 blue=vec3(.05,.10,.2)*smoothstep(-.12,.25,m0);
      vec3 base=soil*1.55*(max(mu,0.)*L*(1.-.62*shade)+blue*.55);
      float sp=max(dot(n,normalize(sun-d)),0.);
      base+=water*L*(pow(sp,260.)*.8+pow(sp,34.)*.12)*(1.-shade)*step(0.,m0);
      float dark=smoothstep(.06,-.16,m0);
      float lamp1=max(k.r-.075,0.)/.925;                          // below that is only picture noise
      vec3 city=vec3(1.,.68,.34)*pow(lamp1,1.2)*1.15+vec3(1.,.92,.78)*pow(lamp1,3.5)*1.7;
      base+=dark*(city*(1.-.8*cover)+soil*vec3(.034,.045,.074)*1.35+water*vec3(.0002,.0006,.0017));
      vec3 cl=vec3(.93)*(max(m0*.94+.06,0.)*L*(1.+clamp((c-cs)*1.3,-.35,.3))+blue*.9)+dark*vec3(.0035,.0048,.0078);
      col=mix(col,mix(base,cl,cover*.93),land);
    }
    // the air in front of the ground, or along the edge
    float dt=TOP*TOP-near2;
    if(dt>0.){
      int steps=disc>0.?8:14;float a=max(0.,-b-sqrt(dt)),z=disc>0.?t:-b+sqrt(dt),st=(z-a)/float(steps),oR=0.,oM=0.;vec3 sR=vec3(0.),sM=vec3(0.);
      for(int i=0;i<steps;i++){vec3 p=eye+d*(a+(float(i)+.5)*st);float h=max(0.,length(p)-1.),dR=exp(-h/HR)*st,dM=exp(-h/HM)*st;
        oR+=dR;oM+=dM;vec3 l=lightAt(p)*exp(-(BR*oR+BM*1.1*oM));sR+=l*dR;sM+=l*dM;}
      float m=dot(d,sun),gg=.5776,pR=.0597*(1.+m*m),pM=.1194*((1.-gg)*(1.+m*m))/((2.+gg)*pow(1.+gg-1.52*m,1.5)),amt=mix(1.,haze,land);
      col=col*exp(-(BR*oR*.75+BM*oM)*amt)+5.2*amt*(sR*BR*pR+sM*BM*pM*.5);
    }
    col=1.-exp(-col*2.9);col=max(mix(vec3(dot(col,vec3(.2126,.7152,.0722))),col,1.1),0.);
    col=pow(col,vec3(1./2.2));col=mix(col,col*col*(3.-2.*col),.5)+(hash(vec3(gl_FragCoord.xy,1.))-.5)/255.;
    O=vec4(col*fade,1.);}`;
  const shader = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  let prog, at;
  const build = () => {
    prog = gl.createProgram(); gl.attachShader(prog, shader(gl.VERTEX_SHADER, vert)); gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, frag)); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    const names = {}; at = n => names[n] ??= gl.getUniformLocation(prog, n);
    gl.useProgram(prog); gl.bindVertexArray(gl.createVertexArray()); ['day', 'aux', 'sky', 'tiles', 'lamps'].forEach((n, i) => gl.uniform1i(at(n), i));
  };
  try { build(); } catch (e) { console.error(e); return null; }

  const vec = (lat, lon) => [Math.cos(lat * RAD) * Math.cos(lon * RAD), Math.sin(lat * RAD), -Math.cos(lat * RAD) * Math.sin(lon * RAD)];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cap = (x, a, b) => Math.min(b, Math.max(a, x)), wrap = x => ((x + 540) % 360 + 360) % 360 - 180;
  const dpr = () => Math.min(devicePixelRatio || 1, 2);

  // --- pictures: a small set first, then the sharp one, then close-ups of the ground when needed
  const SNOW = [1, 1, .9, .45, .1, 0, 0, 0, 0, .2, .6, 1][new Date().getMonth()];
  const image = async name => { const r = await fetch(`earth/${name}.jpg`); if (!r.ok) throw new Error(name + ' ' + r.status); return createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); };
  const picture = async (name, unit) => {
    const bmp = await image(name), ani = gl.getExtension('EXT_texture_filter_anisotropic');
    const t = gl.createTexture(), old = tex[unit]; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bmp); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    if (ani) gl.texParameterf(gl.TEXTURE_2D, ani.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(ani.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    if (unit === 1) texel = [1 / bmp.width, 1 / bmp.height]; if (old) gl.deleteTexture(old); tex[unit] = t; bmp.close(); dirty = true;
  };
  let tex = [], texel = [1 / 2048, 1 / 1024], ready = false, fade = 0, borders = [], land = {}, loading = 0;
  const lean = navigator.connection?.saveData || navigator.deviceMemory <= 2;
  const sheets = [{ dir: 'd', name: 'slot', unit: 3, store: gl.RGBA8, form: gl.RGBA }, { dir: 'n', name: 'lamp', unit: 4, store: gl.R8, form: gl.RED }];
  const loadAll = async () => {
    try {
      tex = []; for (const s of sheets) { s.atlas = null; s.have = new Set(); s.slots = Array.from({ length: 16 }, () => ({ want: '', i: -1, j: -1, a: 0 })); }
      const [b, c, d] = await Promise.all([...['borders', 'countries', 'detail'].map(async n => (await fetch(`earth/${n}.json`)).json()), ...['day-s', 'aux-s', 'sky-s'].map(picture)]);
      land = c; for (const s of sheets) s.have = new Set(d[s.dir]); borders = b.map(l => { const o = []; for (let i = 0; i < l.length; i += 2) o.push(vec(l[i + 1], l[i])); return o; });
      ready = true; el.classList.add('ready'); api.set(raw);
      if (!lean && gl.getParameter(gl.MAX_TEXTURE_SIZE) >= 4096) for (const [i, n] of ['day', 'aux', 'sky'].entries()) if (innerWidth > 700 || !i) await picture(n, i);
    } catch (e) { console.error(e); if (!ready) onError?.(); }
  };
  // Close-ups: ground and city lights are cut in 16 x 8 patches. Sixteen fit in one texture, each patch has a fixed seat.
  const closeUp = async (sheet, t, s) => {
    s.want = t.id; loading++;
    try {
      const bmp = await image(sheet.dir + '/' + t.id); if (s.want !== t.id) return;
      gl.activeTexture(gl.TEXTURE0 + sheet.unit);
      if (!sheet.atlas) { sheet.atlas = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, sheet.atlas); gl.texStorage2D(gl.TEXTURE_2D, 1, sheet.store, 4096, 4096); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); }
      gl.texSubImage2D(gl.TEXTURE_2D, 0, (t.i & 3) * 1024, (t.j & 3) * 1024, sheet.form, gl.UNSIGNED_BYTE, bmp); bmp.close(); s.i = t.i; s.j = t.j; s.a = 0;
    } catch (e) { console.error(e); s.want = s.i < 0 ? '' : s.i + '-' + s.j; } finally { loading--; dirty = true; }
  };
  const lookClose = () => {
    if (!ready || lean || loading > 5 || unit / dpr() * (cam.d - 1) * 16384 / 2 / Math.PI > 2.6) return;
    const sun = sunNow(), want = sheets.map(() => new Map());
    for (let y = .03; y < 1; y += .105) for (let x = .02; x < 1; x += .08) {
      const p = below(x * W, y * H); if (!p) continue;
      const i = Math.floor((p[1] + 180) / 22.5) & 15, j = Math.min(7, Math.floor((90 - p[0]) / 22.5)), id = i + '-' + j, far = Math.hypot(x * W - mid[0], y * H - mid[1]), lit = dot(vec(...p), sun);
      sheets.forEach((s, n) => { if (s.have.has(id) && (n ? lit < .08 : lit > -.16) && !(want[n].get(id)?.far < far)) want[n].set(id, { id, i, j, far }); });
    }
    sheets.forEach((sheet, k) => { const seat = new Set(); for (const t of [...want[k].values()].sort((a, b) => a.far - b.far)) { const n = (t.i & 3) + 4 * (t.j & 3); if (seat.has(n)) continue; seat.add(n); if (sheet.slots[n].want !== t.id && loading < 6) closeUp(sheet, t, sheet.slots[n]); } });
  };

  // --- camera
  const FAR = 3.7, NEAR = 1.4, TAN = Math.tan(17 * RAD);
  const cam = { lat: 34, lon: 8, d: FAR }, vel = { lat: 0, lon: 0 }, opts = { now: true, clouds: true };
  let W = 0, H = 0, edge = 0, mid = null, goal = [0, 0], unit = 1, dirty = true, scale = 1, spin = calm.matches ? 0 : 45000, flight = null, basis;
  const orient = () => { const p = vec(cam.lat, cam.lon), r = vec(0, cam.lon + 90), f = p.map(x => -x); basis = { p, r, f, u: [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]] }; };
  // screen place of a point on the ground, null when it is behind the horizon, and the other way round
  const see = v => { const c = dot(v, basis.p); if (c < 1 / cam.d + .004) return null; const z = cam.d - c; return [mid[0] + dot(v, basis.r) / z / unit, mid[1] - dot(v, basis.u) / z / unit, c]; };
  const below = (x, y) => {
    const a = (x - mid[0]) * unit, b = (mid[1] - y) * unit, l = Math.hypot(1, a, b), d = basis.f.map((f, i) => (f + a * basis.r[i] + b * basis.u[i]) / l), e = basis.p.map(v => v * cam.d), k = dot(e, d), q = k * k - cam.d * cam.d + 1;
    if (q < 0) return null; const p = e.map((v, i) => v + d[i] * (-k - Math.sqrt(q))); return [Math.asin(cap(p[1], -1, 1)) / RAD, Math.atan2(-p[2], p[0]) / RAD];
  };
  // turn the camera so that place p lies under the screen point at
  const pin = ({ p, at }) => {
    orient(); const q = below(...at); if (!q) return;
    const v = vec(...q), x = dot(v, basis.r), y = dot(v, basis.u), z = dot(v, basis.p), s = Math.sin(p[0] * RAD) / Math.hypot(y, z); if (Math.abs(s) > 1) return;
    const lat = cap(Math.asin(s) - Math.atan2(y, z), -84 * RAD, 84 * RAD); cam.lat = lat / RAD; cam.lon = wrap(p[1] - Math.atan2(x, z * Math.cos(lat) - y * Math.sin(lat)) / RAD);
  };
  const sunNow = () => {
    if (!opts.now) return vec(cam.lat * .5 + 18, cam.lon - 32);
    const n = Date.now() / 864e5 - 10957.5, gm = (357.528 + .9856003 * n) * RAD, l = (280.46 + .9856474 * n + 1.915 * Math.sin(gm) + .02 * Math.sin(2 * gm)) * RAD, ob = 23.439 * RAD;
    return vec(Math.asin(Math.sin(ob) * Math.sin(l)) / RAD, wrap(Math.atan2(Math.cos(ob) * Math.sin(l), Math.cos(l)) / RAD - 280.46062 - 360.98564737 * n));
  };
  const size = () => {
    W = el.clientWidth; H = el.clientHeight; if (!W || !H) return;
    const css = getComputedStyle(el), v = n => parseFloat(css.getPropertyValue(n)) || 0, r = dpr(), free = H - v('--head') - v('--foot');
    unit = 2 * TAN / Math.min(W, free); goal = [W / 2 + v('--dx'), v('--sheet') ? H * (1 - v('--sheet')) / 2 : v('--head') + free / 2]; if (!mid || calm.matches) mid = [...goal]; edge = W + 2 * Math.min(0, v('--dx'));
    if (top.width !== Math.round(W * r) || top.height !== Math.round(H * r)) { top.width = Math.round(W * r); top.height = Math.round(H * r); }
    dirty = true;
  };
  const paint = moving => {
    const r = dpr() * (moving ? scale : 1), w = Math.round(W * r), h = Math.round(H * r), near = cap((cam.d - 1.45) / 1.1, 0, 1);
    if (ground.width !== w || ground.height !== h) { ground.width = w; ground.height = h; }
    gl.viewport(0, 0, w, h); gl.uniform2f(at('mid'), mid[0] * r, h - mid[1] * r); gl.uniform1f(at('px'), unit / r);
    gl.uniform3fv(at('eye'), basis.p.map(x => x * cam.d)); gl.uniform3fv(at('R'), basis.r); gl.uniform3fv(at('U'), basis.u); gl.uniform3fv(at('F'), basis.f); gl.uniform3fv(at('sun'), sunNow());
    gl.uniform1f(at('clouds'), opts.clouds ? near : 0); gl.uniform1f(at('haze'), .4 + .32 * near); gl.uniform1f(at('snow'), SNOW); gl.uniform1f(at('fade'), fade); gl.uniform2fv(at('texel'), texel);
    for (const s of sheets) gl.uniform3fv(at(s.name), s.slots.flatMap(x => [x.i, x.j, x.a])); gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  // --- marks
  const RED = '#ff3b2a';
  let raw = [], pts = [], groups = [], hot = null, chosen = null, groupedAt = 0;
  const radius = p => p.n > 1 ? 9 + Math.min(8, Math.sqrt(p.n) * 2) : p.items[0].severity === 3 ? 7 : 5;
  const group = () => {
    const k = unit * (cam.d - 1), lim = Math.cos(20 * k); groups = []; groupedAt = cam.d;
    const join = (a, b) => { a.items.push(...b.items); a.all.push(...b.all); a.n += b.n; a.fresh ||= b.fresh; const s = a.all.reduce((x, v) => x.map((y, i) => y + v[i]), [0, 0, 0]), l = Math.hypot(...s); a.c = s.map(x => x / l); };
    for (const p of pts) { const o = { items: [p.item], all: [p.v], c: p.v, n: 1, fresh: p.fresh }, near = groups.find(o => dot(o.c, p.v) > lim); if (near) join(near, o); else groups.push(o); }
    for (let i = 0; i < groups.length; i++) for (let j = i + 1; j < groups.length; j++) if (dot(groups[i].c, groups[j].c) > Math.cos((radius(groups[i]) + radius(groups[j]) + 4) * k)) { join(groups[i], groups[j]); groups.splice(j, 1); i = -1; break; }
    if (hot && !groups.includes(hot)) hot = null;
  };
  const nameOf = p => { const c = p.items[0].place?.city; return p.n === 1 ? p.items[0].org : c && p.items.every(i => i.place?.city === c) ? c : ''; };
  const marks = now => {
    const r = top.width / W; g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, W, H); if (!ready) return;
    const lines = cap((2.7 - cam.d) / .9, 0, 1) * .5;
    if (lines) { g.strokeStyle = `rgba(255,255,255,${lines})`; g.lineWidth = .8; g.beginPath(); for (const l of borders) { let pen = false; for (const v of l) { const s = see(v); if (s) pen ? g.lineTo(s[0], s[1]) : g.moveTo(s[0], s[1]); pen = !!s; } } g.stroke(); }
    if (Math.abs(cam.d / groupedAt - 1) > .02) group();
    const boxes = [];
    for (const p of groups) { const s = see(p.c); p.on = !!s; if (!s) continue; [p.x, p.y] = s; p.a = cap((s[2] - 1 / cam.d) * 9, .2, 1) * (chosen && !p.items.some(i => chosen.includes(i.id)) ? .4 : 1); const R = radius(p); boxes.push([p.x - R, p.y - R, p.x + R, p.y + R]); }
    for (const p of groups) {
      if (!p.on) continue; const R = radius(p);
      if (p.fresh) { const k = calm.matches ? .3 : now / 2000 % 1; g.strokeStyle = '#fff'; g.globalAlpha = p.a * (1 - k) * .8; g.lineWidth = 1.2; g.beginPath(); g.arc(p.x, p.y, R + 2 + k * 18, 0, 7); g.stroke(); }
      g.globalAlpha = p.a; g.fillStyle = RED; g.strokeStyle = '#fff'; g.lineWidth = 1.3; g.beginPath(); g.arc(p.x, p.y, R, 0, 7); g.fill(); g.stroke();
      if (p.n > 1) { g.fillStyle = '#fff'; g.font = `700 ${Math.round(R * .5 + 6)}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(p.n, p.x, p.y + .5); }
    }
    g.globalAlpha = 1; if (cam.d < 2.6) for (const p of groups) if (p.on && p.a > .6 && p !== hot) label(p, nameOf(p), boxes);
    if (hot?.on) label(hot, nameOf(hot) || hot.items.slice(0, 3).map(i => i.org).join(', ') + (hot.n > 3 ? ' …' : ''));
  };
  const label = (p, text, boxes) => {
    if (!text) return; g.font = `14px ${FONT}`; g.textBaseline = 'middle'; g.textAlign = 'left'; const w = g.measureText(text).width, R = radius(p) + 7;
    for (const x of [p.x + R, p.x - R - w]) {
      const b = [x - 3, p.y - 9, x + w + 3, p.y + 9]; if (b[0] < 4 || b[2] > edge - 4 || boxes?.some(o => o[0] < b[2] && o[2] > b[0] && o[1] < b[3] && o[3] > b[1])) continue;
      boxes?.push(b); g.lineJoin = 'round'; g.lineWidth = 3.5; g.strokeStyle = 'rgba(0,0,0,.75)'; g.strokeText(text, x, p.y + .5); g.fillStyle = '#fff'; g.fillText(text, x, p.y + .5); return;
    }
  };
  const under = (x, y, slack) => { let best = null, d = slack; for (const p of groups) { if (!p.on) continue; const k = Math.hypot(p.x - x, p.y - y) - radius(p); if (k < d) { d = k; best = p; } } return best; };

  // --- loop, runs only while the globe is on screen
  let going = false, beat = false, seen = true, last = 0, slow = 16, sunAt = 0, lookAt = 0, was = false;
  const frame = now => {
    if (!el.isConnected || !seen || document.hidden || !W) { going = false; return; }
    const dt = Math.min(60, now - last); last = now; let moving = false;
    if (flight) {
      const k = Math.min(1, (now - flight.t) / flight.ms), e = k < .5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2;
      cam.lat = flight.a.lat + (flight.b.lat - flight.a.lat) * e; cam.lon = wrap(flight.a.lon + flight.turn * e); cam.d = flight.a.d + (flight.b.d - flight.a.d) * e + Math.sin(Math.PI * e) * flight.lift;
      moving = true; if (k === 1) flight = null;
    } else if (drag.size || now - rolled < 120) moving = true;
    else if (Math.abs(vel.lat) + Math.abs(vel.lon) > .002) { cam.lat = cap(cam.lat + vel.lat * dt, -84, 84); cam.lon = wrap(cam.lon + vel.lon * dt); const f = .996 ** dt; vel.lat *= f; vel.lon *= f; moving = true; }
    else if (spin > 0 && ready) { cam.lon = wrap(cam.lon + dt * .0022 * cap(spin / 4000, 0, 1)); spin -= dt; moving = true; }
    if (aim) {
      cam.d += (aim - cam.d) * (calm.matches ? 1 : 1 - Math.exp(-dt / 70)); if (Math.abs(aim - cam.d) < .001) { cam.d = aim; aim = 0; }
      if (grip) pin(grip);
      moving = true;
    }
    if (Math.hypot(goal[0] - mid[0], goal[1] - mid[1]) > .4) { const k = 1 - Math.exp(-dt / 110); mid = mid.map((x, i) => x + (goal[i] - x) * k); moving = true; }
    if (ready && fade < 1) { fade = calm.matches ? 1 : Math.min(1, fade + dt / 700); dirty = true; }
    for (const { slots } of sheets) for (const s of slots || []) if (s.i >= 0 && s.a < 1) { s.a = calm.matches ? 1 : Math.min(1, s.a + dt / 350); dirty = true; }
    if (now - sunAt > 30000) { sunAt = now; dirty = true; }
    if (moving || dirty || was) {
      if (moving && was) { slow = slow * .9 + dt * .1; if (slow > 26 && scale > .45) { scale *= .9; slow = 18; } else if (slow < 14 && scale < 1) scale = Math.min(1, scale * 1.02); }
      orient(); if (ready) paint(moving); dirty = false; marks(now);
      if (now - lookAt > 180 || !moving) { lookAt = now; lookClose(); }
    } else if (!calm.matches && (beat = !beat) && pts.some(p => p.fresh)) marks(now); // every second frame is enough for the rings
    was = moving; requestAnimationFrame(frame);
  };
  const wake = () => { dirty = true; if (!going) { going = true; last = performance.now(); requestAnimationFrame(frame); } };

  // --- hands
  const drag = new Map(); let from = null, pinch = 0, moved = 0, rolled = -1e4, aim = 0, grip = null;
  const hold = () => { spin = aim = 0; flight = null; vel.lat = vel.lon = 0; };
  // turn by so many pixels: the ground follows the hand
  const turn = (x, y) => { const k = (cam.d - 1) * unit / RAD, lat = y * k, lon = x * k / Math.max(.35, Math.cos(cam.lat * RAD)); cam.lat = cap(cam.lat + lat, -84, 84); cam.lon = wrap(cam.lon + lon); dirty = true; return [lat, lon]; };
  const zoom = f => { cam.d = cap(1 + (cam.d - 1) * f, NEAR, FAR); dirty = true; };
  const spot = e => { const r = top.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  top.addEventListener('pointerdown', e => { top.setPointerCapture(e.pointerId); hold(); drag.set(e.pointerId, spot(e)); from = drag.size === 1 ? { at: spot(e), t: e.timeStamp } : null; pinch = 0; wake(); });
  top.addEventListener('pointermove', e => {
    const p = spot(e), old = drag.get(e.pointerId);
    if (!old) { const u = under(...p, 8); if (u !== hot) { hot = u; top.style.cursor = u ? 'pointer' : ''; dirty = true; } return; }
    const ms = Math.max(8, e.timeStamp - moved), [lat, lon] = turn((old[0] - p[0]) / drag.size, (p[1] - old[1]) / drag.size); moved = e.timeStamp; drag.set(e.pointerId, p);
    if (!calm.matches && drag.size === 1) { vel.lon = vel.lon * .6 + lon / ms * .4; vel.lat = vel.lat * .6 + lat / ms * .4; }
    if (drag.size === 2) { const [a, b] = [...drag.values()], s = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoom(pinch / s); pinch = s; }
  });
  const up = e => {
    if (!drag.delete(e.pointerId)) return; const p = spot(e); if (e.timeStamp - moved > 80) vel.lat = vel.lon = 0;
    if (from && e.type === 'pointerup' && Math.hypot(p[0] - from.at[0], p[1] - from.at[1]) < 7 && e.timeStamp - from.t < 600) { vel.lat = vel.lon = 0; const u = under(...p, e.pointerType === 'mouse' ? 8 : 18); if (u) pick(u); }
    from = null; pinch = 0; dirty = true;
  };
  top.addEventListener('pointerup', up); top.addEventListener('pointercancel', up);
  top.addEventListener('pointerleave', () => { if (hot) { hot = null; dirty = true; } });
  // Two fingers on a touchpad turn the globe, spreading them zooms in on the place under the pointer (browsers report that as wheel with ctrl).
  // A mouse wheel zooms. It moves in whole notches of 120, a touchpad starts with small steps.
  const glide = (f, at) => { orient(); const p = f < 1 && below(...at); grip = p && Math.abs(p[0]) < 80 ? { p, at } : null; aim = cap(1 + ((aim || cam.d) - 1) * f, NEAR, FAR); };
  const roll = e => {
    const notch = !e.ctrlKey && !e.deltaX && e.timeStamp - rolled > 400 && (e.deltaMode === 1 || (e.wheelDeltaY && e.wheelDeltaY % 120 === 0)), px = e.deltaMode ? 33 : 1;
    e.preventDefault(); spin = 0; flight = null; vel.lat = vel.lon = 0; hot = null;
    if (notch) glide(Math.exp(Math.sign(e.deltaY) * cap(Math.abs(e.deltaMode ? e.deltaY / 3 : e.wheelDeltaY / 120), .5, 4) * .28), spot(e)); // Firefox counts lines, three per notch
    else if (e.ctrlKey) glide(Math.exp(cap(e.deltaY * px, -30, 30) * .016), spot(e));
    else { rolled = e.timeStamp; grip = null; turn(e.deltaX * px, -e.deltaY * px); }
    wake();
  };
  // Safari on a Mac has its own events for spreading two fingers
  let grown = 1;
  top.addEventListener('gesturestart', e => { e.preventDefault(); grown = 1; });
  top.addEventListener('gesturechange', e => { e.preventDefault(); if (drag.size) return; spin = 0; flight = null; glide((grown / e.scale) ** 1.6, spot(e)); grown = e.scale; wake(); });
  top.addEventListener('keydown', e => { const s = (cam.d - 1) * 5, m = { ArrowLeft: [0, -s], ArrowRight: [0, s], ArrowUp: [s, 0], ArrowDown: [-s, 0] }[e.key]; if (m) { hold(); cam.lat = cap(cam.lat + m[0], -84, 84); cam.lon = wrap(cam.lon + m[1]); } else if (e.key === '+' || e.key === '=') api.zoom(.7); else if (e.key === '-') api.zoom(1.4); else return; e.preventDefault(); dirty = true; });
  const pick = p => {
    const wide = Math.max(...p.all.map(a => Math.acos(cap(dot(a, p.c), -1, 1)))), d = p.n > 1 && wide > .004 ? cap(1 + wide / 26 / unit, NEAR, cam.d) : Math.min(cam.d, 1.8);
    api.fly(Math.asin(cap(p.c[1], -1, 1)) / RAD, Math.atan2(-p.c[2], p.c[0]) / RAD, d); chosen = p.items.map(i => i.id); onPick(p.items);
  };

  const api = {
    el, wake, roll,
    where: x => x.place ? [x.place.lat, x.place.lon] : land[x.country] || null,
    set(list) { raw = list; pts = list.map(x => { const w = api.where(x.item); return w && { ...x, v: vec(w[0], w[1]) }; }).filter(Boolean); hot = null; if (W) group(); wake(); },
    options(o) { Object.assign(opts, o); wake(); },
    choose(ids) { chosen = ids; wake(); },
    layout() { size(); wake(); },
    fly(lat, lon, d) {
      hold(); const b = { lat: cap(lat, -84, 84), lon, d: cap(d, NEAR, FAR) }, turn = wrap(lon - cam.lon), way = Math.hypot(turn, lat - cam.lat);
      if (calm.matches) Object.assign(cam, b); else flight = { a: { ...cam }, b, turn, t: performance.now(), ms: cap(800 + way * 14, 900, 2400), lift: cap(way / 90, 0, 1) * Math.max(0, 3 - (cam.d + b.d) / 2) * .8 };
      wake();
    },
    country(c) { const w = land[c]; if (w) api.fly(w[0], w[1], cap(1 + w[2] / 1550, 1.5, 3.2)); },
    zoom(f) { hold(); const d = cap(1 + (cam.d - 1) * f, NEAR, FAR); if (calm.matches) cam.d = d; else flight = { a: { ...cam }, b: { ...cam, d }, turn: 0, t: performance.now(), ms: 350, lift: 0 }; wake(); },
    home() { api.fly(34, 8, FAR); },
    state: () => ({ ...cam, ready, groups: groups.filter(p => p.on).map(p => ({ x: p.x, y: p.y, n: p.n, name: nameOf(p) })), sharp: sheets.map(x => x.slots.filter(s => s.i >= 0).length) }),
  };
  new ResizeObserver(() => { size(); wake(); }).observe(el);
  new IntersectionObserver(([x]) => { seen = x.isIntersecting; if (seen) wake(); }).observe(el);
  document.addEventListener('visibilitychange', wake);
  ground.addEventListener('webglcontextlost', e => { e.preventDefault(); ready = false; }); ground.addEventListener('webglcontextrestored', () => { build(); loadAll(); });
  orient(); loadAll();
  return api;
}
