// The logo as a sculpture standing in a real-looking sea at sunrise.
// 1 unit = 100 px of the original logo; y = 0 is the waterline.
(() => {
  const stage = document.getElementById('stage'), canvas = document.getElementById('sea');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const T = THREE;
  let renderer;
  try { renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); }
  catch { return; } // no WebGL: the flat logo and gradient stay
  renderer.toneMapping = T.NeutralToneMapping;
  const small = innerWidth < 821;
  renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 2 : 1.75));

  const EYE = 2.7, FOV = 24, WATERLINE = 912;
  const X = x => (x - 800) / 100, Y = y => (WATERLINE - y) / 100;
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(FOV, 1, 1, 6000);
  const sun = new T.Vector3(0, .1, -1);

  /* ---------- sky (shared with the water so the horizon melts together) ---------- */
  const SKY = `
    uniform vec3 uSun;
    float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
    float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
      return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
    float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<6;i++){ s+=a*vn(p); p=mat2(1.6,1.2,-1.2,1.6)*p; a*=.5; } return s; }
    vec3 skyBase(vec3 d){
      float y=max(d.y,0.), c=max(dot(d,normalize(uSun)),0.);
      vec3 col=mix(vec3(.90,.75,.59),vec3(.62,.78,.90),smoothstep(0.,.13,y));
      col=mix(col,vec3(.20,.44,.74),smoothstep(.08,.62,y));
      col+=vec3(1.,.62,.30)*pow(c,28.)*.20;
      col+=vec3(1.,.80,.55)*pow(c,260.)*.75;
      return col; }`;
  const skyMat = new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false,
    uniforms: { uSun: { value: sun }, uTime: { value: 0 } },
    vertexShader: `varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec3 vD; uniform float uTime; ${SKY}
      void main(){
        vec3 d=normalize(vD), col=skyBase(d);
        if(d.y<0.) col=mix(col,vec3(.03,.13,.27),smoothstep(0.,-.12,d.y));
        else {
          vec2 p=d.xz/(d.y+.11)*vec2(.55,1.25)+vec2(uTime*.004,0.);
          float n=fbm(p+fbm(p*.7)*.9), m=smoothstep(.50,.86,n)*smoothstep(.015,.10,d.y);
          float c=max(dot(d,normalize(uSun)),0.);
          vec3 lit=mix(vec3(.93,.93,.96),vec3(1.25,1.02,.82),pow(c,7.));
          col=mix(col,lit,m*.62);
          col+=vec3(6.,4.6,2.6)*smoothstep(.99984,.99990,c)+vec3(.9,.55,.2)*pow(c,2600.);
        }
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const sky = new T.Mesh(new T.SphereGeometry(4500, 48, 32), skyMat);
  scene.add(sky);

  /* ---------- water ---------- */
  const normals = new T.TextureLoader().load(window.WATER_NORMALS, () => { ready = true; draw(0); });
  normals.wrapS = normals.wrapT = T.RepeatWrapping;
  normals.anisotropy = 8;
  const res = small ? 768 : 1024;
  const water = new T.Water(new T.PlaneGeometry(9000, 9000), {
    textureWidth: res, textureHeight: res, waterNormals: normals,
    sunColor: 0xffd9a8, waterColor: 0x0a4a8c, distortionScale: 2.2, clipBias: .001
  });
  water.rotation.x = -Math.PI / 2;
  water.material.uniforms.uSun = { value: sun };
  water.material.uniforms.sunDirection.value = sun;
  water.material.fragmentShader = `
    uniform sampler2D mirrorSampler, normalSampler; uniform float time, distortionScale;
    uniform vec3 sunColor, eye, waterColor; varying vec4 mirrorCoord, worldPosition;
    ${SKY}
    vec3 N(vec2 p, float dist){
      vec3 a=texture2D(normalSampler,p/19.+vec2(time*.011,time*.017)).xyz*2.-1.;
      vec3 b=texture2D(normalSampler,mat2(.8,.6,-.6,.8)*p/43.+vec2(-time*.009,time*.008)).xyz*2.-1.;
      vec3 c=texture2D(normalSampler,mat2(.6,-.8,.8,.6)*p/131.+vec2(time*.003,time*.005)).xyz*2.-1.;
      vec3 d=texture2D(normalSampler,mat2(.9,-.44,.44,.9)*p/6.3+vec2(-time*.021,time*.034)).xyz*2.-1.;
      float near=1./(1.+dist*.012);
      vec2 s=d.xy*.42*near*near+a.xy*.6*near+b.xy*.75*mix(near,1.,.35)+c.xy*.7;
      return normalize(vec3(s.x,1.35,s.y)); }
    void main(){
      vec3 toEye=eye-worldPosition.xyz; float dist=length(toEye); vec3 V=toEye/dist;
      vec3 n=N(worldPosition.xz,dist);
      vec2 off=n.xz*vec2(.35,1.)*(.004+.55/dist)*distortionScale;
      vec3 refl=texture2D(mirrorSampler,mirrorCoord.xy/mirrorCoord.w+off).rgb;
      refl=min(refl,vec3(1.6));
      float cs=dot(V,n), cosT=.5*(cs+sqrt(cs*cs+.022));
      float F=.03+.83*pow(1.-cosT,5.2);
      vec3 body=waterColor*(.38+.75*cosT)+vec3(.0,.12,.15)*pow(max(n.z*.9+.2,0.),2.);
      vec3 col=mix(body,refl,clamp(F,0.,.92));
      vec3 H=normalize(V+normalize(uSun));
      col+=sunColor*(pow(max(dot(n,H),0.),520.)*9.+pow(max(dot(n,H),0.),70.)*.16);
      vec3 hz=skyBase(normalize(vec3(-V.x,0.,-V.z)));
      col=mix(col,hz,1.-exp(-pow(dist/900.,1.3)));
      gl_FragColor=vec4(col,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`;
  scene.add(water);

  /* ---------- the logo ---------- */
  const logo = new T.Group();
  scene.add(logo);
  const paint = hex => new T.MeshPhysicalMaterial({ color: hex, roughness: .38, metalness: 0, clearcoat: .7, clearcoatRoughness: .12, envMapIntensity: .85 });
  const blue = paint(0x003a98), green = paint(0x9ccb00);
  blue.envMapIntensity = .5;
  const solid = (shape, depth, mat, z) => {
    const b = .05, g = new T.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: b, bevelOffset: -b, bevelThickness: b, bevelSegments: 4, curveSegments: 120 });
    const m = new T.Mesh(g, mat);
    m.position.z = z - depth;
    logo.add(m);
  };
  const n = new T.Shape();
  [[706,251],[956,251],[1027,529],[1189,251],[1426,251],[1123,786],[873,786],[801,501],[641,786],[391,786]]
    .forEach(([x, y], i) => i ? n.lineTo(X(x), Y(y)) : n.moveTo(X(x), Y(y)));
  solid(n, 1.7, blue, 0);

  // Arc: two circles measured from the logo file, cut the same way at both ends
  const arc = new T.Shape(), ang = (x, y, cx, cy) => Math.atan2(cy - y, x - cx);
  let a0 = ang(385, 695, 907, 552), a1 = ang(1314, 185, 907, 552);
  arc.moveTo(X(385), Y(695));
  arc.absarc(X(907), Y(552), 5.515, a0, a1, true);
  arc.lineTo(X(1220), Y(185));
  arc.absarc(X(904), Y(546), 4.815, ang(1220, 185, 904, 546), ang(427, 597, 904, 546), false);
  arc.closePath();
  solid(arc, 1.0, green, -.35);

  // The two waves: a rounded bar bent along the logo's own wave, slowly travelling
  const uT = { value: 0 };
  const waveMat = green.clone();
  waveMat.onBeforeCompile = s => {
    s.uniforms.uT = uT;
    s.vertexShader = 'uniform float uT;\n' + s.vertexShader
      .replace('#include <beginnormal_vertex>', `float ph=1.4817*(position.x+4.55)-uT; vec3 objectNormal=normalize(vec3(normal.x+.504*sin(ph)*normal.y,normal.y,normal.z));`)
      .replace('#include <begin_vertex>', `vec3 transformed=vec3(position.x,position.y+.34*cos(ph),position.z);`);
  };
  const bar = (() => {
    const pos = [], nor = [], idx = [], prof = [], r = .06, hy = .185, hz = .42, seg = 260;
    [[1,1,0],[-1,1,1],[-1,-1,2],[1,-1,3]].forEach(([sz, sy, q]) => {
      for (let i = 0; i <= 4; i++) { const a = (q + i / 4) * Math.PI / 2; prof.push([sz * (hz - r) + Math.cos(a) * r, sy * (hy - r) + Math.sin(a) * r, Math.cos(a), Math.sin(a)]); }
    });
    const M = prof.length;
    for (let i = 0; i <= seg; i++) for (const [z, y, nz, ny] of prof) { pos.push(-7.95 + 15.9 * i / seg, y, z); nor.push(0, ny, nz); }
    for (let i = 0; i < seg; i++) for (let j = 0; j < M; j++) { const a = i * M + j, b = i * M + (j + 1) % M; idx.push(a, a + M, b, b, a + M, b + M); }
    for (const s of [-1, 1]) {
      const base = pos.length / 3;
      for (const [z, y] of prof) { pos.push(s * 7.95, y, z); nor.push(s, 0, 0); }
      for (let j = 1; j < M - 1; j++) s > 0 ? idx.push(base, base + j + 1, base + j) : idx.push(base, base + j, base + j + 1);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    g.setIndex(idx);
    return g;
  })();
  for (const y of [805.5, 876.5]) {
    const m = new T.Mesh(bar, waveMat);
    m.position.set(0, Y(y), .5);
    m.frustumCulled = false;
    logo.add(m);
  }

  const key = new T.DirectionalLight(0xfff6ea, 2.5);
  key.position.set(-6, 7, 12);
  const rim = new T.DirectionalLight(0xffc98a, 2.2);
  scene.add(key, rim);

  /* ---------- layout: keeps the horizon on the CSS --hz line ---------- */
  let W, H, dist;
  const layout = () => {
    W = stage.clientWidth; H = stage.clientHeight;
    const tall = matchMedia('(max-width:820px) and (max-aspect-ratio:13/10),(max-aspect-ratio:1/1)').matches;
    const hz = tall ? .30 : .56, cx = tall ? .5 : .705;
    const f = H / 2 / Math.tan(FOV * Math.PI / 360);
    const px = tall ? Math.min(W * .88, H * .42) / 16 : Math.min(W * .53, H * .92) / 16;
    dist = f / px;
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    camera.setViewOffset(W, H, W * (.5 - cx), H * (.5 - hz), W, H);
    // The sun sits low in the gap between the N and its arc
    sun.set(X(1105) / dist, (Y(395) - EYE) / dist, -1).normalize();
    rim.position.copy(sun).multiplyScalar(50).setY(14);
  };

  // Reflections on the paint come from this same sky
  layout();
  const envScene = new T.Scene();
  const envSky = new T.Mesh(new T.SphereGeometry(50, 32, 24), skyMat);
  envScene.add(envSky);
  const pm = new T.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(envScene, .02).texture;

  /* ---------- run ---------- */
  let ready = false, t = 0, mx = 0, my = 0, px = 0, py = 0, last = 0, raf = 0;
  const ease = x => 1 - Math.pow(1 - x, 4);
  function draw(dt) {
    if (!ready) return;
    t += dt;
    const k = still ? 1 : ease(Math.min(t / 3.6, 1));
    logo.position.y = -9.6 * (1 - k);
    uT.value = still ? 0 : t * .45;
    water.material.uniforms.time.value = still ? 8 : 8 + t;
    skyMat.uniforms.uTime.value = t;
    px += (mx - px) * Math.min(dt * 2.5, 1);
    py += (my - py) * Math.min(dt * 2.5, 1);
    camera.position.set(px * 1.6, EYE + py * .35, dist);
    renderer.render(scene, camera);
    stage.classList.add('live');
  }
  const loop = now => {
    raf = requestAnimationFrame(loop);
    draw(Math.min((now - last) / 1000, .05));
    last = now;
  };
  const run = on => { cancelAnimationFrame(raf); if (on && !still) { last = performance.now(); raf = requestAnimationFrame(loop); } };
  const ro = new ResizeObserver(() => { layout(); draw(0); });
  ro.observe(stage);
  if (!still && matchMedia('(hover:hover)').matches) addEventListener('pointermove', e => { mx = e.clientX / innerWidth - .5; my = .5 - e.clientY / innerHeight; });
  document.addEventListener('visibilitychange', () => run(!document.hidden));
  canvas.addEventListener('webglcontextlost', () => { run(false); stage.classList.remove('live'); });
  run(true);
})();
