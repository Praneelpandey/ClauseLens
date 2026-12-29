// The 3D scene behind the scroll story. All models are built here from simple shapes.
import * as THREE from "three";
import {RoundedBoxGeometry} from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import {RoomEnvironment} from "three/examples/jsm/environments/RoomEnvironment.js";
import engraving from "./engraving.svg";

const INK = "#17265c", RED = "#d4142f", MARK = "#ffd43b", FONT = '"Anek Latin Variable", system-ui, sans-serif';
const ease = (p, a, b) => { const t = Math.min(1, Math.max(0, (p - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const PW = 2.1, PH = 2.8, TW = 900, TH = 1200;

function wrap(ctx, text, x, y, width, line) {
  let row = "";
  for (const word of text.split(" ")) {
    if (ctx.measureText(row + word).width > width) { ctx.fillText(row, x, y); row = ""; y += line; }
    row += word + " ";
  }
  ctx.fillText(row, x, y);
  return y + line;
}
function canvas(w, h, draw) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  draw(c.getContext("2d"));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
function pageTexture(title, clauses, hot, band, tone = RED) {
  return canvas(TW, TH, ctx => {
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, TW, TH);
    if (band) ctx.drawImage(band, 0, 0, TW, 190);
    ctx.fillStyle = INK; ctx.font = `700 58px ${FONT}`;
    ctx.fillText(title, 70, band ? 290 : 130);
    clauses.forEach((text, i) => {
      const y = (band ? 390 : 240) + i * 235;
      if (i === hot) {
        ctx.fillStyle = tone === RED ? "#fbe0e4" : "#dff1e8"; ctx.strokeStyle = tone; ctx.lineWidth = 7;
        ctx.beginPath(); ctx.roundRect(48, y - 58, TW - 96, 205, 14); ctx.fill(); ctx.stroke();
      }
      ctx.fillStyle = INK; ctx.font = `450 42px ${FONT}`;
      wrap(ctx, text, 70, y, TW - 150, 56);
    });
  });
}
function screenTexture(message) {
  return canvas(540, 1120, ctx => {
    ctx.fillStyle = message ? "#eef2f9" : INK; ctx.fillRect(0, 0, 540, 1120);
    if (message) {
      ctx.fillStyle = INK; ctx.fillRect(0, 0, 540, 150);
      ctx.fillStyle = "#fff"; ctx.font = `650 44px ${FONT}`; ctx.fillText("Landlord", 40, 104);
      ctx.fillStyle = MARK; ctx.beginPath(); ctx.roundRect(50, 210, 455, 450, 30); ctx.fill();
      ctx.fillStyle = INK; ctx.font = `500 42px ${FONT}`;
      wrap(ctx, "Hello, before I sign, please change clause 4. My deposit should come back minus documented costs only.", 82, 278, 400, 56);
      ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.roundRect(35, 710, 330, 120, 30); ctx.fill();
      ctx.fillStyle = INK; ctx.fillText("Let me check.", 68, 785);
    } else {
      ctx.fillStyle = "#fff"; ctx.fillRect(110, 270, 320, 430);
      ctx.fillStyle = "#b9c5dc"; for (let i = 0; i < 8; i++) ctx.fillRect(145, 330 + i * 42, i % 3 === 2 ? 150 : 245, 12);
      ctx.strokeStyle = MARK; ctx.lineWidth = 12; ctx.lineCap = "round";
      for (const [x, y, a, b] of [[75, 235, 1, 1], [465, 235, -1, 1], [75, 735, 1, -1], [465, 735, -1, -1]]) {
        ctx.beginPath(); ctx.moveTo(x + a * 60, y); ctx.lineTo(x, y); ctx.lineTo(x, y + b * 60); ctx.stroke();
      }
      ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(270, 960, 58, 0, 7); ctx.fill();
      ctx.lineWidth = 7; ctx.strokeStyle = "#fff"; ctx.beginPath(); ctx.arc(270, 960, 76, 0, 7); ctx.stroke();
    }
  });
}

export async function createWorld(el) {
  const band = new Image();
  band.src = engraving;
  await Promise.all([band.decode().catch(() => {}), document.fonts.load(`700 58px ${FONT}`), document.fonts.load(`450 42px ${FONT}`)]);
  const renderer = new THREE.WebGLRenderer({canvas: el, antialias: true, alpha: true});
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, 1, .1, 60), room = new RoomEnvironment();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(room, .04).texture;
  scene.environmentIntensity = .55;
  const sun = new THREE.DirectionalLight("#fff", 2.1);
  sun.position.set(-3, 5, 7); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.radius = 7; sun.shadow.bias = -.0004;
  Object.assign(sun.shadow.camera, {left: -5, right: 5, top: 5, bottom: -5, far: 20});
  scene.add(sun);
  const stage = new THREE.Group();
  scene.add(stage);
  const add = (geo, mat, parent = stage, shadow = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = shadow; parent.add(m); return m; };
  const wall = add(new THREE.PlaneGeometry(30, 30), new THREE.ShadowMaterial({opacity: .1, color: INK}), scene, false);
  wall.position.z = -1; wall.receiveShadow = true;

  // Pages: thin, slightly curled sheets.
  const sheet = new THREE.PlaneGeometry(PW, PH, 20, 24), pos = sheet.attributes.position;
  for (let i = 0; i < pos.count; i++) { const x = pos.getX(i) / PW, y = pos.getY(i) / PH; pos.setZ(i, .10 * x * x + .16 * Math.max(0, x - y - .55) ** 2 * 4); }
  sheet.computeVertexNormals();
  const one = ["1. The monthly rent is INR 12,000.", "2. The security deposit of INR 30,000 is fully refundable upon vacating.", "3. Rent increases by 8% on each anniversary."];
  const two = ["4. If the tenant leaves during the first six months, the entire deposit is forfeited.", "5. The notice period will be decided by the landlord."];
  const plain1 = pageTexture("Rental agreement", one, -1, band), hot1 = pageTexture("Rental agreement", one, 1, band);
  const plain2 = pageTexture("Additional conditions", two, -1), hot2 = pageTexture("Additional conditions", two, 0);
  const fair2 = pageTexture("Additional conditions", ["4. If the tenant leaves during the first six months, only documented costs are deducted.", two[1]], 0, null, "#1d7556");
  const paper = map => { const m = add(sheet, new THREE.MeshStandardMaterial({map, roughness: .85, side: THREE.DoubleSide, envMapIntensity: .8})); m.receiveShadow = true; return m; };
  const p1 = paper(plain1), p2 = paper(plain2);

  // Phone
  const phone = new THREE.Group();
  stage.add(phone);
  const metal = new THREE.MeshStandardMaterial({color: INK, metalness: .75, roughness: .28});
  add(new RoundedBoxGeometry(1.12, 2.3, .13, 6, .06), metal, phone);
  const camScreen = screenTexture(false), chatScreen = screenTexture(true);
  const glassFace = add(new THREE.PlaneGeometry(1.02, 2.18), new THREE.MeshBasicMaterial({map: camScreen}), phone, false);
  glassFace.position.z = .068;

  // Magnifying lens: the disc shows an enlarged piece of the page underneath it.
  const lens = new THREE.Group(), R = .52;
  stage.add(lens);
  add(new THREE.TorusGeometry(R + .04, .065, 20, 72), new THREE.MeshStandardMaterial({color: MARK, metalness: .55, roughness: .25}), lens);
  const grip = add(new THREE.CapsuleGeometry(.085, .8, 8, 20), metal, lens);
  grip.position.set(.76, -.76, 0); grip.rotation.z = Math.PI / 4;
  const disc = new THREE.CircleGeometry(R, 48), flat = disc.attributes.position.clone(), uv = disc.attributes.uv;
  const view = add(disc, new THREE.MeshBasicMaterial({map: hot1}), lens, false);
  const shine = add(new THREE.CircleGeometry(R, 48), new THREE.MeshPhysicalMaterial({color: "#fff", transparent: true, opacity: .14, roughness: .05, metalness: .1}), lens, false);
  shine.position.z = .02;
  const spot = new THREE.Vector3();
  function magnify() {
    const page = lens.position.x < 0 ? p1 : p2;
    page.updateWorldMatrix(true, false); lens.updateWorldMatrix(true, false);
    page.worldToLocal(spot.setFromMatrixPosition(lens.matrixWorld));
    for (let i = 0; i < flat.count; i++) uv.setXY(i, .5 + (spot.x + flat.getX(i) / 1.55) / PW, .5 + (spot.y + flat.getY(i) / 1.55) / PH);
    uv.needsUpdate = true;
    view.material.map = page.material.map;
    view.visible = Math.abs(spot.x) < PW / 2 + .15 && Math.abs(spot.y) < PH / 2 + .2;
  }

  // Red thread, as two halves so it can snap in the middle.
  const red = new THREE.MeshStandardMaterial({color: RED, roughness: .6});
  const A = new THREE.Vector3(-.32, .12, .3), B = new THREE.Vector3(.45, .78, .3);
  const curve = new THREE.CatmullRomCurve3([A, new THREE.Vector3(-.1, -.12, .55), new THREE.Vector3(.14, -.02, .62), B]);
  const half = (from, to) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({length: 24}, (_, i) => curve.getPoint(mix(from, to, i / 23)))), 60, .032, 10);
  const left = add(half(0, .5), red), right = add(half(1, .5), red), rightOut = add(half(.5, 1), red);
  const knots = [A, B].map(v => { const k = add(new THREE.SphereGeometry(.075, 24, 16), red); k.position.copy(v); return k; });
  const draw = (m, t) => { m.visible = t > .01; m.geometry.setDrawRange(0, Math.floor(m.geometry.index.count * Math.min(1, t) / 60) * 60); };

  // Coins
  const face = canvas(256, 256, ctx => {
    ctx.fillStyle = "#f3bd1c"; ctx.fillRect(0, 0, 256, 256); ctx.strokeStyle = "#9a6a00"; ctx.lineWidth = 9; ctx.beginPath(); ctx.arc(128, 128, 104, 0, 7); ctx.stroke();
    ctx.fillStyle = "#7d5500"; ctx.font = `750 150px ${FONT}`; ctx.textAlign = "center"; ctx.fillText("₹", 128, 182);
  });
  const gold = new THREE.MeshStandardMaterial({color: "#e9ae12", metalness: .7, roughness: .3}), front = new THREE.MeshStandardMaterial({map: face, metalness: .35, roughness: .4});
  const coinShape = new THREE.CylinderGeometry(.27, .27, .07, 48).rotateY(Math.PI / 2);
  const coins = Array.from({length: 13}, (_, i) => {
    const m = add(coinShape, [gold, front, front]);
    m.userData = {x: -1.15 + i % 5 * .56 + (i > 9 ? .56 : i > 4 ? .2 : 0), y: -1.42 + Math.floor(i / 5) * .4, z: .75 + i % 3 * .09, tilt: Math.sin(i * 7) * .3, start: i * .009};
    return m;
  });

  function pose(p, time) {
    // 0 to .25 photograph, .25 to .5 compare, .5 to .75 cost, .75 to 1 ask
    const out = ease(p, .16, .28), snap = ease(p, .8, .88), hush = ease(p, .5, .56);
    p1.position.set(mix(-.55, -1.18, out), mix(-.1, 0, out), 0); p1.rotation.set(0, mix(-.34, .13, out), mix(.09, .035, out));
    p2.position.set(mix(-.38, 1.18, out), mix(-.2, .05, out), mix(-.3, 0, out)); p2.rotation.set(0, mix(-.34, -.13, out), mix(.02, -.035, out));
    const hot = p > .37;
    p1.material.map = hot ? hot1 : plain1;
    p2.material.map = snap > .3 ? fair2 : p > .42 ? hot2 : plain2;

    const leave = ease(p, .14, .24), back = ease(p, .76, .86);
    const scan = Math.sin(time * 1.1) * .05;
    phone.visible = leave < 1 || back > 0;
    if (back > 0) { phone.position.set(mix(3.4, .12, back), mix(-2.6, -.3, back) + scan * .5, 1.15); phone.rotation.set(-.06, mix(-1.5, -.2, back), mix(-.5, .05, back)); }
    else { phone.position.set(mix(1.02, 3.6, leave), .1 + scan, mix(1, 1.6, leave)); phone.rotation.set(0, mix(-.42, -1.3, leave), -.07); }
    glassFace.material.map = back > 0 ? chatScreen : camScreen;

    const come = ease(p, .24, .31), over = ease(p, .36, .43), gone = Math.max(ease(p, .47, .54), 0);
    lens.visible = come > 0 && gone < 1;
    lens.position.set(mix(mix(-3.6, -1.25, come), 1.15, over) + gone * 2.8, mix(mix(1.8, .08, come), .8, over) + gone * 2 + scan * .4, .62);
    lens.rotation.z = mix(.5, 0, come) - gone * .6;
    if (lens.visible) magnify();

    const tied = ease(p, .42, .5), loose = 1 - snap * .62;
    draw(left, Math.min(1, tied * 2) * loose);
    draw(rightOut, snap > 0 ? 0 : tied * 2 - 1);
    draw(right, snap > 0 ? loose : 0);
    knots[0].scale.setScalar(Math.max(.001, ease(p, .4, .43))); knots[1].scale.setScalar(Math.max(.001, ease(p, .48, .5)));
    red.color.set(RED).lerp(new THREE.Color(INK), snap);

    coins.forEach(m => {
      const d = m.userData, t = ease(p, .53 + d.start, .61 + d.start), off = ease(p, .74, .82);
      m.visible = t > 0 && off < 1;
      m.position.set(d.x, mix(4, d.y, t) - off * 3.4, d.z);
      m.rotation.set(Math.PI / 2 + (1 - t) * 7, 0, d.tilt + (1 - t) * 3);
    });
    stage.rotation.y = mix(.12, 0, out) - hush * .05 + Math.sin(time * .5) * .012;
  }

  let target = 0, now = 0, raf = 0, on = false;
  function resize() {
    const w = el.clientWidth, h = el.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Keep both pages in view whatever the shape of the screen.
    camera.position.set(0, 0, Math.max(3.9, 4.8 / camera.aspect) / 2 / Math.tan(16 * Math.PI / 180) + .8);
    camera.updateProjectionMatrix();
  }
  function frame(ms) {
    raf = on ? requestAnimationFrame(frame) : 0;
    now += (target - now) * .16;
    pose(now, ms / 1000);
    renderer.render(scene, camera);
  }
  const watch = new ResizeObserver(resize);
  watch.observe(el); resize(); pose(0, 0); renderer.render(scene, camera);
  return {
    go(p) { target = p; },
    run(yes) { on = yes; if (on && !raf) raf = requestAnimationFrame(frame); },
    dispose() {
      on = false; cancelAnimationFrame(raf); watch.disconnect(); room.dispose?.(); pmrem.dispose();
      scene.traverse(o => { o.geometry?.dispose(); [o.material].flat().forEach(m => m?.dispose()); });
      [plain1, hot1, plain2, hot2, fair2, camScreen, chatScreen, face].forEach(t => t.dispose());
      renderer.dispose();
    }
  };
}
