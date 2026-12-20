import type { Topology, GeometryCollection } from "topojson-specification";
import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { feature } from "topojson-client";
import land from "world-atlas/land-110m.json";

const pi = Math.PI;
function texture(draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  draw(canvas.getContext("2d")!);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}
function continents() {
  return texture((c) => {
    const data = feature(
      land as unknown as Topology,
      land.objects.land as unknown as GeometryCollection,
    );
    if (data.type !== "FeatureCollection") return;
    c.fillStyle = "#bdfb89";
    for (const f of data.features) {
      const g = f.geometry;
      if (g.type !== "MultiPolygon" && g.type !== "Polygon") continue;
      for (const polygon of g.type === "Polygon"
        ? [g.coordinates]
        : g.coordinates) {
        c.beginPath();
        for (const ring of polygon)
          for (const [x, y] of ring)
            c.lineTo(((180 + x) * 512) / 360, ((90 - y) * 512) / 180);
        c.fill();
      }
    }
  });
}
export function mount(host: HTMLElement, progress: () => number) {
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(36, 1, 0.1, 60);
  camera.position.z = 11;
  const pmrem = new T.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const env = pmrem.fromScene(room, 0.04);
  room.dispose();
  pmrem.dispose();
  scene.environment = env.texture;
  const root = new T.Group();
  scene.add(root);
  const light = new T.DirectionalLight(0xf2f6ff, 2.2);
  light.position.set(3, 6, 4);
  scene.add(light);
  const rim = new T.DirectionalLight(0xbdabff, 4);
  rim.position.set(-4, 1, -3);
  scene.add(rim);
  function group() {
    const g = new T.Group();
    root.add(g);
    return g;
  }
  function metal(color: number, metalness = 0.62, roughness = 0.23) {
    return new T.MeshStandardMaterial({ color, metalness, roughness });
  }
  const silver = metal(0xe6eaff, 0.88, 0.19),
    lime = metal(0xb9fa50, 0.34),
    dark = metal(0x202937),
    lavender = metal(0x9985fe, 0.38);
  const glass = new T.MeshPhysicalMaterial({
    color: 0x537765,
    metalness: 0.32,
    roughness: 0.15,
    clearcoat: 1,
    transparent: true,
    opacity: 0.83,
  });
  function mesh(
    parent: T.Object3D,
    geometry: T.BufferGeometry,
    material: T.Material,
    x = 0,
    y = 0,
    z = 0,
  ) {
    const m = new T.Mesh(geometry, material);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  }
  function box(
    parent: T.Object3D,
    w: number,
    h: number,
    d: number,
    r: number,
    mat: T.Material,
    x = 0,
    y = 0,
    z = 0,
  ) {
    return mesh(parent, new RoundedBoxGeometry(w, h, d, 5, r), mat, x, y, z);
  }
  function disc(
    parent: T.Object3D,
    r: number,
    d: number,
    mat: T.Material,
    z: number,
  ) {
    const m = mesh(parent, new T.CylinderGeometry(r, r, d, 80), mat, 0, 0, z);
    m.rotation.x = pi / 2;
    return m;
  }
  function ring(
    parent: T.Object3D,
    r: number,
    t: number,
    mat: T.Material,
    z: number,
  ) {
    return mesh(parent, new T.TorusGeometry(r, t, 10, 96), mat, 0, 0, z);
  }
  const wallet = group();
  box(wallet, 3.92, 2.65, 0.32, 0.16, dark, 0, -0.34, -0.53);
  for (let i = 0; i < 3; i++) {
    const card = box(
      wallet,
      3.49,
      2.15,
      0.115,
      0.057,
      [lavender, silver, lime][i],
      -0.16 + i * 0.16,
      1.03 - i * 0.36,
      -0.36 + i * 0.32,
    );
    card.rotation.z = 0.24 - i * 0.16;
    box(card, 0.53, 0.37, 0.04, 0.02, silver, -1.11, 0.57, 0.065);
    for (let j = 0; j < 3; j++)
      box(card, 0.018, 0.32, 0.012, 0.005, dark, -1.23 + j * 0.12, 0.57, 0.09);
    for (let j = 0; j < 4; j++)
      box(card, 0.28, 0.055, 0.018, 0.009, dark, 0.08 + j * 0.4, 0.63, 0.07);
  }
  box(wallet, 4, 2.49, 1.35, 0.25, glass, 0, -0.5, 0);
  box(
    wallet,
    3.94,
    2.42,
    0.32,
    0.16,
    metal(0x283242, 0.48, 0.32),
    0,
    -0.51,
    0.59,
  );
  const logo = texture((c) => {
    c.strokeStyle = "#cbff7c";
    c.lineWidth = 21;
    for (const r of [92, 56, 20]) {
      c.beginPath();
      c.arc(126, 285, r, pi, 2 * pi);
      c.lineTo(126 + r, 340);
      c.moveTo(126 - r, 285);
      c.lineTo(126 - r, 340);
      c.stroke();
    }
    c.font = "bold 65px Arial";
    c.fillStyle = "white";
    c.fillText("Arch402", 236, 304);
  });
  mesh(
    wallet,
    new T.PlaneGeometry(1.72, 1.72),
    new T.MeshBasicMaterial({ map: logo, transparent: true }),
    -0.77,
    -0.64,
    0.755,
  );
  box(wallet, 1.18, 0.68, 0.24, 0.12, glass, 1.48, -0.42, 0.83);
  const snap = disc(wallet, 0.19, 0.07, silver, 0.98);
  snap.position.set(1.25, -0.42, 0.98);
  const band = ring(wallet, 0.125, 0.018, lime, 1.02);
  band.position.set(1.25, -0.42, 1.02);
  const orbit = group();
  for (let i = 0; i < 2; i++) {
    const path = ring(
      orbit,
      3.23 + i * 0.25,
      0.006,
      new T.MeshBasicMaterial({
        color: i ? 0xbbabff : 0xc1fd74,
        transparent: true,
        opacity: 0.45,
      }),
      0,
    );
    path.rotation.set(1.15, i ? 0.32 : -0.45, 0.2);
    mesh(path, new T.SphereGeometry(0.05), lime, 3.23 + i * 0.25);
  }
  function coin(symbol: string) {
    const g = group();
    disc(g, 0.74, 0.2, silver, 0);
    disc(g, 0.685, 0.22, lime, 0);
    ring(g, 0.7, 0.032, silver, 0.1);
    const map = texture((c) => {
      c.fillStyle = c.strokeStyle = "#24332c";
      c.lineWidth = 17;
      c.font = "bold 320px Arial";
      c.textAlign = "center";
      c.fillText(symbol, 256, 367);
      for (let i = 0; i < 2; i++) {
        c.beginPath();
        c.arc(256, 256, 195, pi * (i - 0.36), pi * (i + 0.36));
        c.stroke();
      }
    });
    mesh(
      g,
      new T.PlaneGeometry(1.35, 1.35),
      new T.MeshBasicMaterial({ map, transparent: true }),
      0,
      0,
      0.117,
    );
    return g;
  }
  const coins = [coin("$"), coin("₹"), coin("$")];
  const globe = group();
  mesh(globe, new T.SphereGeometry(2.32, 96, 64), metal(0x233557, 0.38, 0.5));
  const map = continents();
  mesh(
    globe,
    new T.SphereGeometry(2.34, 96, 64),
    new T.MeshBasicMaterial({ map, transparent: true }),
  );
  const points = [];
  for (let j = 0; j < 4000; j++)
    points.push(
      ...new T.Vector3()
        .setFromSphericalCoords(2.36, Math.acos(1 - j / 2000), j * 2.39996)
        .toArray(),
    );
  globe.add(
    new T.Points(
      new T.BufferGeometry().setAttribute(
        "position",
        new T.Float32BufferAttribute(points, 3),
      ),
      new T.PointsMaterial({ color: 0xffffff, size: 0.018 }),
    ),
  );
  function location(lon: number, lat: number) {
    return new T.Vector3().setFromSphericalCoords(
      2.39,
      ((90 - lat) * pi) / 180,
      ((90 + lon) * pi) / 180,
    );
  }
  const start = location(-0.1, 51.5),
    end = location(73, 19);
  const arc = new T.QuadraticBezierCurve3(
    start,
    start.clone().add(end).normalize().multiplyScalar(4.2),
    end,
  );
  const route = mesh(
    globe,
    new T.TubeGeometry(arc, 100, 0.026, 8, false),
    lime,
  );
  for (const p of [start, end])
    mesh(globe, new T.SphereGeometry(0.09), lime).position.copy(p);
  const traveler = mesh(
    globe,
    new T.SphereGeometry(0.12),
    new T.MeshBasicMaterial({ color: 0xffffff }),
  );
  const vault = group();
  box(vault, 3.6, 3.55, 0.18, 0.09, dark, 0, 0, -1);
  for (const side of [-1, 1]) {
    box(vault, 0.18, 3.55, 2.2, 0.09, glass, side * 1.71);
    box(vault, 3.4, 0.18, 2.2, 0.09, glass, 0, side * 1.69);
  }
  const door = new T.Group();
  vault.add(door);
  door.position.set(-1.64, 0, 1.15);
  box(door, 3.3, 3.25, 0.24, 0.12, dark, 1.64);
  const dial = new T.Group();
  door.add(dial);
  dial.position.set(1.64, 0, 0.16);
  disc(dial, 1, 0.22, silver, 0);
  disc(dial, 0.89, 0.23, dark, 0.04);
  ring(dial, 0.76, 0.04, lime, 0.17);
  for (let i = 0; i < 3; i++)
    box(dial, 1.28, 0.115, 0.14, 0.055, silver, 0, 0, 0.24).rotation.z =
      (i * pi) / 3;
  disc(dial, 0.27, 0.22, lime, 0.3);
  host.append(renderer.domElement);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let frame = 0,
    previous = -1,
    tilt = 0;
  function resize() {
    const w = host.clientWidth,
      h = host.clientHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    root.scale.setScalar(0.91 * Math.min(1, w / h));
    previous = -1;
  }
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();
  function pointer(e: PointerEvent) {
    tilt = (e.clientX / innerWidth - 0.5) * 0.3;
  }
  window.addEventListener("pointermove", pointer);
  let lastFrame = 0;
  function render(ms: number) {
    frame = requestAnimationFrame(render);
    const target = progress();
    const elapsed = (ms - lastFrame) / 1000;
    lastFrame = ms;
    const p = reduced.matches
      ? Math.round(target)
      : previous < 0 || Math.abs(target - previous) < 0.0001
        ? target
        : T.MathUtils.damp(previous, target, 12, elapsed);
    if (reduced.matches && previous === p) return;
    previous = p;
    const t = reduced.matches ? 0 : ms * 0.001;
    const influence = (a: number, b = a) =>
      1 - T.MathUtils.smoothstep(Math.max(a - p, p - b), 0, 1);
    function show(g: T.Group, s: number) {
      g.visible = s > 0.005;
      g.scale.setScalar(Math.max(s, 0.001));
    }
    const w = influence(0) + influence(2) + influence(7);
    const earth = influence(1) + influence(6);
    show(wallet, w);
    show(globe, earth);
    show(vault, influence(4, 5));
    show(orbit, 1 - 0.45 * earth);
    root.rotation.y = reduced.matches ? 0 : tilt;
    wallet.rotation.set(
      0.21 + 0.04 * Math.sin(t),
      -0.44 + 0.1 * Math.cos(t * 0.7) + 0.56 * Math.sin(p * pi),
      -0.14,
    );
    wallet.position.y = -0.12 + 0.09 * Math.sin(t * 1.2);
    orbit.rotation.z = 0.12 * Math.sin(t * 0.45) + p * 0.5;
    globe.rotation.y = -2.2 + 0.23 * Math.sin(t * 0.5) + 0.8 * Math.sin(p * pi);
    const travel = Math.min(1, Math.max(0, (p - 5.35) * 1.6));
    route.geometry.setDrawRange(0, Math.floor(travel * 100) * 48);
    traveler.visible = p > 5;
    traveler.position.copy(arc.getPoint(travel));
    vault.rotation.set(0.2, -0.32 + 0.09 * Math.sin(t), 0);
    const release = T.MathUtils.smoothstep(p, 4.1, 5);
    dial.rotation.z = release * pi;
    door.rotation.y = -release * 1.35;
    coins.forEach((coin, i) => {
      const fx = influence(3);
      const open = influence(4, 5);
      show(
        coin,
        w * (i === 0 ? 0.93 : i === 1 ? 0.67 : 0) +
          fx * (i === 1 ? 1.75 : 1) +
          open * 0.8,
      );
      const angle = t * 0.35 + i * pi;
      coin.position.set(
        (i === 0 ? 2.03 : -2.02) * w +
          0.2 * Math.sin(angle) * w +
          (i - 1) * 1.8 * fx,
        (i === 0 ? 1.94 : -1.45) * w +
          0.21 * Math.cos(angle) +
          (i === 1 ? 0 : i === 0 ? 1.35 : -1.35) * fx +
          open * (i - 1) * 0.92,
        1.1 * w + fx * (i === 1 ? 1 : 0) + open * (i === 2 ? release * 2.1 : 0),
      );
      coin.rotation.set(
        0.19 * Math.sin(angle),
        0.38 * Math.cos(angle) + 0.8 * Math.sin(p * pi),
        0.22 * Math.cos(angle),
      );
    });
    renderer.render(scene, camera);
  }
  render(0);
  return () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
    window.removeEventListener("pointermove", pointer);
    scene.traverse((o) => {
      if (o instanceof T.Mesh || o instanceof T.Points) {
        o.geometry.dispose();
        o.material.map?.dispose();
        o.material.dispose();
      }
    });
    env.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  };
}
