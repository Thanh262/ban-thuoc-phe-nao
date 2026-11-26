// Sân khấu 3D dùng chung: một renderer duy nhất, chuyển canvas qua lại giữa các màn.
// three.js chỉ được tải khi cần (import động) để màn đầu mở nhanh.
// Máy không có WebGL, bật tiết kiệm dữ liệu, hoặc vẽ quá chậm → trả về false để giữ ảnh 2D.

const MODEL_SIZE = 1.6; // mọi mô hình được co về cùng kích thước này
const SPIN_SPEED = 0.45; // rad/giây
const SLOW_FRAME_MS = 50; // trung bình chậm hơn mức này (~20 fps) thì bỏ 3D

let libsPromise;
let stage;
let active = null; // { container, object, raf, ... }
let mountId = 0;
let tooSlow = false;
const modelCache = new Map();
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

export function canUse3D() {
  if (tooSlow) return false;
  if (new URLSearchParams(location.search).has('2d')) return false;
  if (navigator.connection?.saveData) return false;
  if (navigator.deviceMemory && navigator.deviceMemory < 2) return false;
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

function loadLibs() {
  libsPromise ??= Promise.all([import('three'), import('three/addons/loaders/GLTFLoader.js')]).then(
    ([THREE, { GLTFLoader }]) => ({ THREE, loader: new GLTFLoader() }),
  );
  return libsPromise;
}

function loadModel(url) {
  if (!modelCache.has(url)) {
    const p = loadLibs().then(({ loader }) => loader.loadAsync(url).then((gltf) => gltf.scene));
    p.catch(() => modelCache.delete(url)); // lỗi mạng: lần sau thử lại
    modelCache.set(url, p);
  }
  return modelCache.get(url);
}

/** Tải trước thư viện + mô hình (gọi trong lúc mở hộp quà). */
export function preload(url) {
  if (!canUse3D()) return;
  loadModel(url).catch(() => {});
}

function createStage(THREE) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.domElement.className = 'stage-canvas';

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xfff4e8, 0x8c6f5a, 2.2));
  const sun = new THREE.DirectionalLight(0xffffff, 2.4);
  sun.position.set(2.5, 4, 3);
  scene.add(sun);

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  camera.position.set(0, 0.9, 4.4);
  camera.lookAt(0, -0.05, 0);

  // Bóng mềm giả: một tấm gradient tròn nằm dưới chân, không cần bóng đổ thật.
  const tex = document.createElement('canvas');
  tex.width = tex.height = 128;
  const ctx = tex.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(40,20,10,0.38)');
  grad.addColorStop(1, 'rgba(40,20,10,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.9, 1.9),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(tex), transparent: true, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -MODEL_SIZE / 2;
  scene.add(shadow);

  const pivot = new THREE.Group();
  scene.add(pivot);

  return { THREE, renderer, scene, camera, pivot, shadow };
}

/** Co mô hình về cùng cỡ, đặt chân chạm bóng, tâm ở giữa. */
function normalize(THREE, object) {
  const box = new THREE.Box3().setFromObject(object);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  // Con dài (cá heo) được nới thêm một chút, vẫn vừa khung khi xoay ngang.
  const scale = MODEL_SIZE / Math.max(size.y, Math.max(size.x, size.z) * 0.8);
  const wrap = new THREE.Group();
  object.position.sub(center);
  wrap.add(object);
  wrap.scale.setScalar(scale);
  wrap.userData.baseY = -MODEL_SIZE / 2 + (size.y * scale) / 2;
  wrap.position.y = wrap.userData.baseY;
  return wrap;
}

function buildPodium(THREE) {
  const g = new THREE.Group();
  const flat = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, flatShading: true });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.08, 0.3, 10), flat('#F3A878'));
  base.position.y = 0.15;
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.92, 0.06, 10), flat('#FFD8B8'));
  top.position.y = 0.33;
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.7, 0.8), flat('#FF7A45'));
  box.position.y = 0.71;
  const ribbon = flat('#FFD54D');
  const r1 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.72, 0.82), ribbon);
  r1.position.y = 0.71;
  const r2 = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.72, 0.18), ribbon);
  r2.position.y = 0.71;
  g.add(base, top, box, r1, r2);
  for (const s of [-1, 1]) {
    const bow = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.32, 4), ribbon);
    bow.position.set(s * 0.15, 1.16, 0);
    bow.rotation.z = s * 1.0;
    g.add(bow);
  }
  return g;
}

/**
 * Gắn cảnh 3D vào container. source: 'podium' hoặc đường dẫn GLB.
 * Trả về true nếu 3D hiện được, false nếu nên giữ ảnh 2D.
 */
export async function mount(container, source) {
  const id = ++mountId;
  if (!canUse3D()) return false;
  let THREE, object;
  try {
    ({ THREE } = await loadLibs());
    object = source === 'podium' ? buildPodium(THREE) : (await loadModel(source)).clone();
  } catch (err) {
    console.warn('Không tải được 3D, dùng ảnh 2D', err);
    return false;
  }
  if (id !== mountId || !container.isConnected) return false; // người dùng đã chuyển màn

  stage ??= createStage(THREE);
  unmount();
  const { renderer, pivot } = stage;
  const wrap = normalize(THREE, object);
  pivot.add(wrap);
  pivot.rotation.y = -0.5;

  const canvas = renderer.domElement;
  container.append(canvas);
  const w = canvas.clientWidth || container.clientWidth;
  const h = canvas.clientHeight || container.clientHeight;
  renderer.setSize(w, h, false);
  stage.camera.aspect = w / h;
  stage.camera.updateProjectionMatrix();

  active = { container, wrap, raf: 0, last: 0, frames: 0, slowTime: 0, spinVel: SPIN_SPEED, drag: null };
  attachDrag(canvas);
  active.raf = requestAnimationFrame(frame);
  container.classList.add('is-3d');
  return true;
}

export function unmount() {
  if (!active) return;
  cancelAnimationFrame(active.raf);
  stage.pivot.remove(active.wrap);
  active.container.classList.remove('is-3d');
  stage.renderer.domElement.remove();
  active = null;
}

function frame(now) {
  const a = active;
  if (!a) return;
  a.raf = requestAnimationFrame(frame);
  const dt = a.last ? Math.min((now - a.last) / 1000, 0.1) : 0;
  a.last = now;

  // Theo dõi tốc độ: bỏ 10 khung đầu (biên dịch shader), đo 45 khung tiếp theo.
  a.frames++;
  if (a.frames > 10 && a.frames <= 55) {
    a.slowTime += dt * 1000;
    if (a.frames === 55 && a.slowTime / 45 > SLOW_FRAME_MS) {
      tooSlow = true;
      console.warn('Máy vẽ 3D chậm, chuyển sang ảnh 2D');
      unmount();
      return;
    }
  }

  const { pivot } = stage;
  if (!a.drag) {
    // Sau khi thả tay, tốc độ xoay trở về dần mức tự động.
    const target = reducedMotion ? 0 : SPIN_SPEED;
    a.spinVel += (target - a.spinVel) * Math.min(dt * 2, 1);
    pivot.rotation.y += a.spinVel * dt;
  }
  if (!reducedMotion) {
    const t = now / 1000;
    a.wrap.position.y = a.wrap.userData.baseY + Math.abs(Math.sin(t * 2.2)) * 0.06;
    a.wrap.rotation.z = Math.sin(t * 1.6) * 0.05;
  }
  stage.renderer.render(stage.scene, stage.camera);
}

function attachDrag(canvas) {
  if (canvas.dataset.drag) return;
  canvas.dataset.drag = '1';
  canvas.addEventListener('pointerdown', (e) => {
    if (!active) return;
    canvas.setPointerCapture(e.pointerId);
    active.drag = { x: e.clientX, t: e.timeStamp };
  });
  canvas.addEventListener('pointermove', (e) => {
    const d = active?.drag;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dt = Math.max((e.timeStamp - d.t) / 1000, 0.001);
    stage.pivot.rotation.y += dx * 0.012;
    active.spinVel = (dx * 0.012) / dt;
    d.x = e.clientX;
    d.t = e.timeStamp;
  });
  const end = () => {
    if (active) active.drag = null;
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
}

/**
 * Chụp con vật ở góc đẹp, độ phân giải cao, rồi gọi draw(canvas) ngay lập tức
 * (canvas WebGL chỉ còn hình trong cùng lượt chạy). Trả về false nếu không có 3D.
 */
export function snapshot(size, draw) {
  if (!active) return false;
  const { renderer, scene, camera, pivot } = stage;
  const prev = { rot: pivot.rotation.y, y: active.wrap.position.y, z: active.wrap.rotation.z, ratio: renderer.getPixelRatio() };
  const canvas = renderer.domElement;
  const cssW = canvas.clientWidth;
  const cssH = canvas.clientHeight;

  pivot.rotation.y = -0.55;
  active.wrap.position.y = active.wrap.userData.baseY;
  active.wrap.rotation.z = 0;
  renderer.setPixelRatio(1);
  renderer.setSize(size, size, false);
  camera.aspect = 1;
  camera.updateProjectionMatrix();
  renderer.render(scene, camera);
  try {
    draw(canvas);
  } finally {
    pivot.rotation.y = prev.rot;
    active.wrap.position.y = prev.y;
    active.wrap.rotation.z = prev.z;
    renderer.setPixelRatio(prev.ratio);
    renderer.setSize(cssW, cssH, false);
    camera.aspect = cssW / cssH;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  }
  return true;
}
