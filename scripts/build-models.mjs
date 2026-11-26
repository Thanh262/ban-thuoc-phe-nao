// Chạy: npm run models
// Dựng 5 con vật low-poly từ các khối hình đơn giản rồi xuất ra public/models/<id>.glb.
// Muốn dùng mô hình CC0 tải về thay thế: đặt file GLB cùng tên vào public/models/ là xong.
import { mkdirSync, writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// GLTFExporter cần FileReader của trình duyệt; Node chỉ có Blob nên vá tạm.
globalThis.FileReader ??= class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then((buf) => {
      this.result = buf;
      this.onloadend?.();
    });
  }
};

const materials = new Map();
function mat(color) {
  if (!materials.has(color)) {
    materials.set(color, new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, flatShading: true }));
  }
  return materials.get(color);
}

/** Một khối: hình học + màu + vị trí/tỉ lệ/góc xoay. Pháp tuyến phẳng để ra chất low-poly. */
function part(parent, geo, color, pos, scale = [1, 1, 1], rot = [0, 0, 0]) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.deleteAttribute('uv');
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, mat(color));
  mesh.position.set(...pos);
  mesh.scale.set(...scale);
  mesh.rotation.set(...rot);
  parent.add(mesh);
  return mesh;
}

const ball = (r, detail = 1) => new THREE.IcosahedronGeometry(r, detail);
const cyl = (rt, rb, h, seg = 6) => new THREE.CylinderGeometry(rt, rb, h, seg);
const cone = (r, h, seg = 5) => new THREE.ConeGeometry(r, h, seg);
const arc = (r, tube, angle) => new THREE.TorusGeometry(r, tube, 4, 8, angle);

const INK = '#2B2118';
const WHITE = '#FFFFFF';

function eyes(g, x, y, z, r = 0.065) {
  for (const s of [-1, 1]) {
    part(g, ball(r, 1), INK, [s * x, y, z]);
    part(g, ball(r * 0.35, 0), WHITE, [s * x + r * 0.3, y + r * 0.35, z + r * 0.8]);
  }
}

/** Ống thẳng nối từ điểm a theo hướng dir (đã chuẩn hóa) dài len. */
function limb(g, color, radius, from, dir, len) {
  const d = new THREE.Vector3(...dir).normalize();
  const mesh = part(g, cyl(radius, radius, len), color, [0, 0, 0]);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
  mesh.position.set(from[0] + d.x * len * 0.5, from[1] + d.y * len * 0.5, from[2] + d.z * len * 0.5);
  return [from[0] + d.x * len, from[1] + d.y * len, from[2] + d.z * len];
}

// ---------------- Sư tử ----------------
function lion() {
  const g = new THREE.Group();
  const FUR = '#E8A93E';
  const MANE = '#A2542B';
  const CREAM = '#F6DDB0';
  part(g, ball(0.5), FUR, [0, 0.62, -0.05], [0.9, 0.85, 1.25]);
  for (const x of [-0.25, 0.25]) for (const z of [-0.4, 0.33]) part(g, cyl(0.12, 0.11, 0.42), FUR, [x, 0.21, z]);
  for (const x of [-0.25, 0.25]) part(g, ball(0.12), CREAM, [x, 0.05, 0.4], [1, 0.6, 1.2]);
  // Bờm: một khối tròn + vòng gai nhọn.
  part(g, ball(0.52), MANE, [0, 1.2, 0.33], [1, 1, 0.7]);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    part(g, cone(0.15, 0.32, 4), MANE, [Math.cos(a) * 0.52, 1.2 + Math.sin(a) * 0.52, 0.28], [1, 1, 0.7], [0, 0, a - Math.PI / 2]);
  }
  part(g, ball(0.38), FUR, [0, 1.2, 0.55]);
  for (const s of [-1, 1]) {
    part(g, ball(0.11), FUR, [s * 0.27, 1.5, 0.48]);
    part(g, ball(0.06), MANE, [s * 0.27, 1.5, 0.55]);
  }
  part(g, ball(0.18), CREAM, [0, 1.07, 0.84], [1.3, 0.8, 0.8]);
  part(g, ball(0.065), INK, [0, 1.15, 0.97], [1.4, 0.8, 1]);
  eyes(g, 0.14, 1.27, 0.86);
  const tip = limb(g, FUR, 0.04, [0, 0.72, -0.6], [0, 0.6, -0.8], 0.6);
  part(g, ball(0.11), MANE, tip);
  return g;
}

// ---------------- Cá heo ----------------
function dolphin() {
  const root = new THREE.Group();
  const SKIN = '#4BA3E3';
  const BELLY = '#DCEFFB';
  const WATER = '#9FD4F5';
  const FOAM = '#E4F4FD';

  // Vũng nước + giọt bắn: cá heo đang nhảy lên.
  part(root, cyl(0.62, 0.68, 0.08, 10), WATER, [0, 0.04, -0.3]);
  part(root, cyl(0.42, 0.42, 0.03, 10), FOAM, [0, 0.09, -0.3]);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    part(root, ball(0.05 + (i % 3) * 0.015, 0), FOAM, [Math.cos(a) * 0.62, 0.14 + (i % 2) * 0.12, -0.3 + Math.sin(a) * 0.62]);
  }

  const jump = new THREE.Group();
  jump.position.set(0, 1.0, 0);
  jump.rotation.x = -0.45; // ngóc mũi lên
  root.add(jump);
  const g = new THREE.Group();
  g.position.y = -1; // các khối bên dưới viết quanh y = 1
  jump.add(g);

  part(g, ball(0.5), SKIN, [0, 1, -0.05], [0.75, 0.7, 1.7]);
  part(g, ball(0.45), BELLY, [0, 0.9, 0.1], [0.62, 0.52, 1.5]);
  part(g, ball(0.4), SKIN, [0, 1.08, 0.55], [1, 0.95, 1.1]);
  part(g, cyl(0.09, 0.16, 0.32, 6), SKIN, [0, 0.98, 0.98], [1, 0.9, 1], [Math.PI / 2, 0, 0]);
  part(g, ball(0.1), BELLY, [0, 0.91, 0.98], [1, 0.5, 1.6]);
  part(g, cone(0.2, 0.42, 4), SKIN, [0, 1.42, -0.12], [0.3, 1, 1], [-0.5, 0, 0]);
  for (const s of [-1, 1]) {
    part(g, cone(0.13, 0.38, 4), SKIN, [s * 0.4, 0.8, 0.3], [0.3, 1, 1], [0.3, 0, s * -(Math.PI / 2 + 0.5)]);
  }
  part(g, cyl(0.1, 0.24, 0.55), SKIN, [0, 1.02, -1.0], [1, 1, 0.8], [-Math.PI / 2, 0, 0]);
  for (const s of [-1, 1]) {
    const fluke = new THREE.Group();
    fluke.position.set(s * 0.12, 1.02, -1.3);
    fluke.rotation.y = s * 0.9;
    part(fluke, cone(0.15, 0.42, 4), SKIN, [0, 0, -0.15], [1, 1, 0.3], [-Math.PI / 2, 0, 0]);
    g.add(fluke);
  }
  eyes(g, 0.21, 1.2, 0.84, 0.07);
  return root;
}

// ---------------- Mèo ----------------
function cat() {
  const g = new THREE.Group();
  const FUR = '#9AA4B5';
  const STRIPE = '#6E7889';
  const PINK = '#F28CA0';
  part(g, ball(0.5), FUR, [0, 0.56, -0.05], [0.82, 0.8, 1.1]);
  for (let i = 0; i < 3; i++) part(g, cyl(0.42, 0.42, 0.06, 8), STRIPE, [0, 0.62, -0.32 + i * 0.2], [0.84, 1, 0.42], [Math.PI / 2, 0, 0]);
  for (const x of [-0.2, 0.2]) {
    for (const z of [-0.35, 0.3]) part(g, cyl(0.1, 0.1, 0.34), FUR, [x, 0.17, z]);
    part(g, ball(0.11), WHITE, [x, 0.05, 0.34], [1, 0.6, 1.2]);
  }
  part(g, ball(0.42), FUR, [0, 1.13, 0.33]);
  for (const s of [-1, 1]) {
    part(g, cone(0.15, 0.3, 4), FUR, [s * 0.24, 1.5, 0.3], [1, 1, 0.6], [0, 0, s * -0.35]);
    part(g, cone(0.08, 0.18, 4), PINK, [s * 0.235, 1.48, 0.36], [1, 1, 0.4], [0, 0, s * -0.35]);
  }
  for (const x of [-0.1, 0, 0.1]) part(g, cyl(0.03, 0.03, 0.14, 4), STRIPE, [x, 1.47, 0.42], [1, 1, 0.6], [0.5, 0, 0]);
  part(g, ball(0.17), WHITE, [0, 1.01, 0.66], [1.3, 0.8, 0.8]);
  part(g, ball(0.05), PINK, [0, 1.09, 0.78], [1.3, 0.8, 1]);
  eyes(g, 0.15, 1.21, 0.69);
  for (const s of [-1, 1]) for (const dy of [-0.02, 0.04]) {
    limb(g, WHITE, 0.006, [s * 0.18, 1.03 + dy, 0.74], [s, dy * 4, 0.15], 0.28);
  }
  // Đuôi dựng thẳng hình dấu hỏi.
  let p = limb(g, FUR, 0.07, [0, 0.66, -0.55], [0, 0.6, -0.8], 0.42);
  part(g, ball(0.07), FUR, p);
  p = limb(g, FUR, 0.07, p, [0, 1, 0], 0.4);
  part(g, ball(0.075), FUR, p);
  p = limb(g, STRIPE, 0.07, p, [0, 0.5, 0.85], 0.14);
  part(g, ball(0.075), STRIPE, p);
  return g;
}

// ---------------- Khỉ ----------------
function monkey() {
  const g = new THREE.Group();
  const FUR = '#8B5A3C';
  const SKIN = '#E9C9A0';
  part(g, ball(0.45), FUR, [0, 0.55, 0], [0.95, 1.05, 0.85]);
  part(g, ball(0.3), SKIN, [0, 0.5, 0.25], [1, 1.2, 0.5]);
  for (const s of [-1, 1]) {
    part(g, ball(0.16), FUR, [s * 0.25, 0.16, 0.25], [1, 0.8, 1.4]);
    part(g, ball(0.09), SKIN, [s * 0.25, 0.1, 0.45], [1.2, 0.7, 1]);
  }
  // Tay phải vẫy, tay trái buông.
  let hand = limb(g, FUR, 0.075, [0.36, 0.85, 0.05], [0.6, 0.8, 0.1], 0.55);
  part(g, ball(0.1), SKIN, hand);
  hand = limb(g, FUR, 0.075, [-0.36, 0.85, 0.05], [-0.35, -0.94, 0.2], 0.5);
  part(g, ball(0.1), SKIN, hand);
  part(g, ball(0.38), FUR, [0, 1.2, 0.05]);
  part(g, ball(0.3), SKIN, [0, 1.16, 0.25], [1.1, 1, 0.6]);
  part(g, ball(0.16), SKIN, [0, 1.04, 0.38], [1.3, 0.85, 0.8]);
  for (const s of [-1, 1]) {
    part(g, ball(0.15), FUR, [s * 0.4, 1.25, 0], [1, 1, 0.5]);
    part(g, ball(0.09), SKIN, [s * 0.42, 1.25, 0.05], [1, 1, 0.4]);
    part(g, ball(0.022, 0), INK, [s * 0.045, 1.08, 0.51]);
  }
  eyes(g, 0.11, 1.25, 0.41);
  part(g, arc(0.065, 0.013, Math.PI), INK, [0, 1.01, 0.5], [1, 1, 1], [0, 0, Math.PI]);
  const tail = part(g, arc(0.22, 0.05, Math.PI * 1.5), FUR, [0, 0.5, -0.55]);
  tail.rotation.set(0, Math.PI / 2, 0);
  return g;
}

// ---------------- Gấu trúc ----------------
function panda() {
  const g = new THREE.Group();
  const W = '#F7F7F2';
  const B = '#2A2A2E';
  const BAMBOO = '#6CBF84';
  part(g, ball(0.55), W, [0, 0.6, 0], [1, 1, 0.9]);
  part(g, ball(0.56), B, [0, 0.88, 0], [1.03, 0.35, 0.93]);
  for (const s of [-1, 1]) {
    part(g, ball(0.2), B, [s * 0.32, 0.18, 0.3], [1, 0.8, 1.3]);
    part(g, ball(0.17), B, [s * 0.42, 0.7, 0.3], [0.9, 1.4, 0.9]);
    part(g, ball(0.14), B, [s * 0.3, 1.72, 0.05]);
    part(g, ball(0.1), B, [s * 0.15, 1.38, 0.47], [1, 1.4, 0.5], [0, 0, s * 0.5]);
  }
  part(g, ball(0.45), W, [0, 1.35, 0.1]);
  for (const s of [-1, 1]) {
    part(g, ball(0.1), B, [s * 0.15, 1.38, 0.48], [1, 1.4, 0.5], [0, 0, s * 0.5]);
    part(g, ball(0.04), WHITE, [s * 0.15, 1.4, 0.53]);
    part(g, ball(0.022, 0), INK, [s * 0.15, 1.4, 0.565]);
  }
  part(g, ball(0.15), W, [0, 1.24, 0.47], [1.2, 0.8, 0.8]);
  part(g, ball(0.06), B, [0, 1.28, 0.58], [1.3, 0.8, 0.8]);
  // Cây tre đang ôm.
  const bamboo = new THREE.Group();
  bamboo.position.set(0.4, 0.95, 0.42);
  bamboo.rotation.z = 0.35;
  part(bamboo, cyl(0.05, 0.05, 0.9), BAMBOO, [0, 0, 0]);
  for (const y of [-0.25, 0.05, 0.35]) part(bamboo, cyl(0.06, 0.06, 0.03), '#4E9A63', [0, y, 0]);
  part(bamboo, cone(0.06, 0.22, 3), BAMBOO, [0.1, 0.42, 0], [1, 1, 0.3], [0, 0, -0.9]);
  g.add(bamboo);
  return g;
}

const builders = { lion, dolphin, cat, monkey, panda };
const outDir = new URL('../public/models/', import.meta.url);
mkdirSync(outDir, { recursive: true });

/** Gộp mọi khối cùng màu thành một mesh: ít lệnh vẽ hơn, file gọn hơn. */
function mergeByMaterial(group, name) {
  group.updateMatrixWorld(true);
  const buckets = new Map();
  group.traverse((o) => {
    if (!o.isMesh) return;
    const geo = o.geometry.clone().applyMatrix4(o.matrixWorld);
    if (!buckets.has(o.material)) buckets.set(o.material, []);
    buckets.get(o.material).push(geo);
  });
  const root = new THREE.Group();
  root.name = name;
  for (const [material, geos] of buckets) {
    const mesh = new THREE.Mesh(mergeGeometries(geos), material);
    mesh.name = `${name}-${material.color.getHexString()}`;
    root.add(mesh);
  }
  return root;
}

const exporter = new GLTFExporter();
for (const [id, build] of Object.entries(builders)) {
  const root = mergeByMaterial(build(), id);
  const scene = new THREE.Scene();
  scene.add(root);
  let tris = 0;
  root.traverse((o) => {
    if (o.isMesh) tris += o.geometry.attributes.position.count / 3;
  });
  const glb = await exporter.parseAsync(scene, { binary: true });
  writeFileSync(new URL(`${id}.glb`, outDir), Buffer.from(glb));
  console.log(`${id.padEnd(8)} ${String(tris).padStart(5)} tam giác  ${(glb.byteLength / 1024).toFixed(1)} KB`);
}
