import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DecalGeometry } from "three/addons/geometries/DecalGeometry.js";

(() => {
  const $ = (id) => document.getElementById(id);

  const PRODUCT_DATA = {
    tshirt: { name: "T-Shirt", model: "models/tshirt.glb", base: 25, viewMap: { front: "posX", back: "negX", side: "posZ" }, path: "M142 71 C169 52 194 45 225 45 C257 45 281 52 308 71 L380 110 L347 180 L316 161 L316 438 C264 454 185 454 134 438 L134 161 L103 180 L70 110 Z", detail: "M186 58 C198 86 252 86 264 58" },
    hoodie: { name: "Hoodie", model: "models/hoodie.glb", base: 42, path: "M128 82 C161 49 185 38 225 38 C267 38 291 49 323 82 L382 116 L350 188 L319 172 L326 448 C271 465 181 465 125 448 L131 172 L101 188 L68 116 Z", detail: "M176 91 C188 51 262 51 276 91 M188 92 C205 120 245 120 263 92" },
    longsleeve: { name: "Long Sleeve", model: "models/longsleeve.glb", base: 32, path: "M145 69 C170 52 196 45 225 45 C254 45 280 52 305 69 L395 122 L369 215 L322 176 L317 440 C265 455 184 455 133 440 L128 176 L81 215 L55 122 Z", detail: "M187 58 C199 86 251 86 263 58" },
    polo: { name: "Polo Shirt", model: "models/polo.glb", base: 34, path: "M143 72 C171 52 195 45 225 45 C255 45 280 52 307 72 L377 111 L348 178 L318 160 L317 438 C265 454 184 454 133 438 L132 160 L102 178 L73 111 Z", detail: "M199 55 L225 104 L251 55 M211 71 L239 71" },
    jacket: { name: "Varsity / Fashion Jacket", model: "models/varsityjacket.glb", base: 55, path: "M122 76 C158 51 189 42 225 42 C263 42 294 51 329 76 L393 124 L357 197 L324 176 L335 453 C278 471 171 471 114 453 L126 176 L93 197 L57 124 Z", detail: "M225 82 L225 446 M180 78 C200 112 250 112 270 78" },
    ziphoodie: { name: "Zip Hoodie / Quarter Zip", model: "models/ziphoodie.glb", base: 46, path: "M128 82 C161 49 185 38 225 38 C267 38 291 49 323 82 L382 116 L350 188 L319 172 L326 448 C271 465 181 465 125 448 L131 172 L101 188 L68 116 Z", detail: "M225 86 L225 448 M176 91 C188 51 262 51 276 91" },
    windbreaker: { name: "Windbreaker / Safety Jacket", model: "models/windbreaker.glb", base: 48, path: "M120 80 C157 52 188 42 225 42 C263 42 294 52 331 80 L398 132 L363 210 L326 185 L336 452 C279 469 171 469 114 452 L124 185 L87 210 L52 132 Z", detail: "M225 82 L225 448 M170 158 H280" },
    cap: { name: "Hat / Cap", model: "models/cap.glb", base: 24, path: "M95 252 C126 154 323 154 355 252 C314 282 141 282 95 252 Z M120 257 C179 294 321 294 405 257 C392 306 330 335 244 336 C158 337 91 309 57 267 C77 270 98 267 120 257 Z", detail: "M132 246 C180 219 276 219 323 246" }
  };

  let activeCanvas;
  let currentView = "front";
  let currentProduct = "tshirt";
  let currentColor = "#111111";
  let savedJson = { front: null, back: null, side: null };
  let syncTimer = null;

  // Three.js state
  let scene, camera, renderer, loader, modelRoot, modelMeshes = [];
  let decalGroup;
  let modelBox = new THREE.Box3();
  let modelSize = new THREE.Vector3(1, 1, 1);
  let modelCenter = new THREE.Vector3(0, 1, 0);
  let raycaster = new THREE.Raycaster();

  function initCanvas() {
    activeCanvas = new fabric.Canvas("designCanvas", {
      preserveObjectStacking: true,
      selection: true,
      backgroundColor: "transparent"
    });

    activeCanvas.on("object:added", scheduleSync);
    activeCanvas.on("object:modified", scheduleSync);
    activeCanvas.on("object:removed", scheduleSync);
    activeCanvas.on("object:moving", scheduleSync);
    activeCanvas.on("object:scaling", scheduleSync);
    activeCanvas.on("object:rotating", scheduleSync);
    activeCanvas.on("selection:created", updateControlsFromObject);
    activeCanvas.on("selection:updated", updateControlsFromObject);
    activeCanvas.on("selection:cleared", syncSummary);
  }

  function initThree() {
    const stage = $("threeStage");
    const note = $("modelNote");
    if (!stage) return;

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x11100d);
    camera = new THREE.PerspectiveCamera(35, stage.clientWidth / Math.max(stage.clientHeight, 1), 0.01, 200);
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(stage.clientWidth, stage.clientHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    stage.innerHTML = "";
    stage.appendChild(renderer.domElement);

    const hemi = new THREE.HemisphereLight(0xffffff, 0x222222, 2.2);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xffffff, 3.5);
    key.position.set(3, 5, 5);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xffdf9b, 1.2);
    fill.position.set(-4, 2, -3);
    scene.add(fill);

    decalGroup = new THREE.Group();
    scene.add(decalGroup);
    loader = new GLTFLoader();

    window.addEventListener("resize", resizeThree);
    animate();
    if (note) note.textContent = "3D decal engine loaded. Logo/text will print on the selected side only.";
  }

  function resizeThree() {
    const stage = $("threeStage");
    if (!stage || !renderer || !camera) return;
    camera.aspect = stage.clientWidth / Math.max(stage.clientHeight, 1);
    camera.updateProjectionMatrix();
    renderer.setSize(stage.clientWidth, stage.clientHeight);
  }

  function animate() {
    requestAnimationFrame(animate);
    renderer?.render(scene, camera);
  }

  function loadModel(productKey) {
    const data = PRODUCT_DATA[productKey] || PRODUCT_DATA.tshirt;
    const note = $("modelNote");
    if (!loader) return;
    if (note) note.textContent = `Loading ${data.name} model: ${data.model}`;

    if (modelRoot) {
      scene.remove(modelRoot);
      modelRoot.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose?.();
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m) => m.dispose?.());
        }
      });
    }
    clearDecals();
    modelMeshes = [];

    loader.load(data.model, (gltf) => {
      modelRoot = gltf.scene;
      normalizeModel(modelRoot);
      modelRoot.traverse((obj) => {
        if (obj.isMesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
          modelMeshes.push(obj);
          if (obj.material) {
            obj.material = obj.material.clone();
            applyColorToMaterial(obj.material, currentColor);
          }
        }
      });
      scene.add(modelRoot);
      updateCameraForView(currentView);
      scheduleSync();
      if (note) note.textContent = `${data.name} loaded. Add text/logo; it will become a real 3D decal on ${currentView.toUpperCase()} only.`;
    }, undefined, () => {
      if (productKey !== "tshirt") {
        if (note) note.textContent = `${data.model} not found. Using T-shirt fallback. Put the exact GLB file inside /models/.`;
        loadModel("tshirt");
      } else if (note) {
        note.textContent = "T-shirt model not found. Test /models/tshirt.glb with Live Server.";
      }
    });
  }

  function normalizeModel(root) {
    const box = new THREE.Box3().setFromObject(root);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);
    const maxDim = Math.max(size.x, size.y, size.z) || 1;
    const scale = 2.25 / maxDim;
    root.scale.setScalar(scale);
    root.position.sub(center.multiplyScalar(scale));
    root.position.y += 0.05;
    modelBox = new THREE.Box3().setFromObject(root);
    modelBox.getSize(modelSize);
    modelBox.getCenter(modelCenter);
  }

  function applyColorToMaterial(material, hex) {
    const color = new THREE.Color(hex);
    const mats = Array.isArray(material) ? material : [material];
    mats.forEach((m) => {
      if (!m) return;
      if (m.name && /zip|metal|button|eye|sole/i.test(m.name)) return;
      if (m.color) m.color.copy(color);
      m.needsUpdate = true;
    });
  }

  function updateCameraForView(view) {
    if (!camera) return;
    modelBox.getSize(modelSize);
    modelBox.getCenter(modelCenter);
    const radius = Math.max(modelSize.x, modelSize.y, modelSize.z, 1);
    const dist = radius * 1.85;
    const y = modelCenter.y + modelSize.y * 0.05;

    // Per-model camera orientation.
    // Most models: front = +Z, back = -Z, side = +X.
    // The uploaded T-shirt GLB is rotated differently, so it needs its own mapping.
    const defaultMap = { front: "posZ", back: "negZ", side: "posX" };
    const productMap = (PRODUCT_DATA[currentProduct] && PRODUCT_DATA[currentProduct].viewMap) || defaultMap;
    const axis = productMap[view] || defaultMap[view] || "posZ";

    if (axis === "posZ") camera.position.set(modelCenter.x, y, modelCenter.z + dist);
    else if (axis === "negZ") camera.position.set(modelCenter.x, y, modelCenter.z - dist);
    else if (axis === "posX") camera.position.set(modelCenter.x + dist, y, modelCenter.z);
    else if (axis === "negX") camera.position.set(modelCenter.x - dist, y, modelCenter.z);
    else if (axis === "posY") camera.position.set(modelCenter.x, modelCenter.y + dist, modelCenter.z);
    else camera.position.set(modelCenter.x, y, modelCenter.z + dist);

    camera.lookAt(modelCenter.x, modelCenter.y + modelSize.y * 0.03, modelCenter.z);
    camera.updateProjectionMatrix();
  }

  function transparentCanvasDataURL() {
    if (!activeCanvas || activeCanvas.getObjects().length === 0) return null;
    const active = activeCanvas.getActiveObject();
    activeCanvas.discardActiveObject();
    activeCanvas.renderAll();
    const url = activeCanvas.toDataURL({ format: "png", multiplier: 3, enableRetinaScaling: true });
    if (active) activeCanvas.setActiveObject(active);
    activeCanvas.renderAll();
    return url;
  }

  function getRayForCurrentView() {
    const target = modelCenter.clone();
    // aim around chest/body area, slightly above center for apparel; cap stays around center.
    if (currentProduct !== "cap") target.y += modelSize.y * 0.08;
    const origin = camera.position.clone();
    const dir = target.clone().sub(origin).normalize();
    return { origin, dir };
  }

  function clearDecals() {
    if (!decalGroup) return;
    while (decalGroup.children.length) {
      const child = decalGroup.children.pop();
      child.geometry?.dispose?.();
      if (child.material?.map) child.material.map.dispose?.();
      child.material?.dispose?.();
    }
  }

  function prepareTexture(tex) {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(renderer?.capabilities?.getMaxAnisotropy?.() || 1, 8);
    tex.needsUpdate = true;
    return tex;
  }

  function loadTextureForExport(dataUrl) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(prepareTexture(new THREE.Texture(image)));
      image.onerror = reject;
      image.src = dataUrl;
    });
  }

  async function syncDecalToModel(options = {}) {
    if (!scene || !modelRoot || !modelMeshes.length) return false;
    clearDecals();
    const dataUrl = transparentCanvasDataURL();
    syncSummary();
    const note = $("modelNote");
    if (!dataUrl) {
      if (note) note.textContent = `${(PRODUCT_DATA[currentProduct] || PRODUCT_DATA.tshirt).name} loaded. Add text/logo to print on ${currentView.toUpperCase()} only.`;
      return false;
    }

    const { origin, dir } = getRayForCurrentView();
    raycaster.set(origin, dir);
    const hits = raycaster.intersectObjects(modelMeshes, true);
    if (!hits.length) {
      if (note) note.textContent = "Could not find model surface for decal. Try another view or model.";
      return false;
    }

    const hit = hits[0];
    const normal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld).normalize();
    const position = hit.point.clone().add(normal.clone().multiplyScalar(0.012));

    const helper = new THREE.Object3D();
    helper.position.copy(position);
    helper.lookAt(position.clone().add(normal));
    const orientation = helper.rotation.clone();

    const width = currentProduct === "cap" ? modelSize.x * 0.45 : modelSize.x * 0.74;
    const height = currentProduct === "cap" ? modelSize.y * 0.32 : modelSize.y * 0.55;
    const depth = Math.max(modelSize.x, modelSize.y, modelSize.z) * 0.18;
    const size = new THREE.Vector3(width, height, depth);

    let tex;
    if (options.waitForTexture) {
      tex = await loadTextureForExport(dataUrl);
    } else {
      tex = new THREE.TextureLoader().load(dataUrl, () => renderer?.render(scene, camera));
      prepareTexture(tex);
    }

    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      alphaTest: 0.05,
      depthTest: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      side: THREE.FrontSide
    });

    const decal = new THREE.Mesh(new DecalGeometry(hit.object, position, orientation, size), mat);
    decal.renderOrder = 20;
    decal.userData.view = currentView;
    decalGroup.add(decal);

    if (note) note.textContent = `${currentView.toUpperCase()} design is now embedded as a 3D decal. It will not repeat on other sides.`;
    return true;
  }

  function scheduleSync() {
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => { syncDecalToModel().catch(console.error); }, 250);
    syncSummary();
  }

  function saveCurrentView() {
    if (!activeCanvas) return;
    savedJson[currentView] = activeCanvas.toJSON(["selectable"]);
  }

  function loadCanvasView(view) {
    activeCanvas.clear();
    activeCanvas.backgroundColor = "transparent";
    const json = savedJson[view];
    if (!json) {
      activeCanvas.renderAll();
      scheduleSync();
      return;
    }
    activeCanvas.loadFromJSON(json, () => {
      activeCanvas.renderAll();
      scheduleSync();
    });
  }

  function switchView(view) {
    saveCurrentView();
    currentView = view;
    document.querySelectorAll(".view-btn").forEach((b) => b.classList.toggle("active", b.dataset.view === view));
    updateCameraForView(view);
    loadCanvasView(view);
    syncSummary();
  }

  function switchProduct(key) {
    saveCurrentView();
    currentProduct = key;
    const data = PRODUCT_DATA[key] || PRODUCT_DATA.tshirt;
    $("previewTitle").textContent = `${data.name} Customizer`;
    $("garmentPath").setAttribute("d", data.path);
    const detail = document.querySelector(".garment-detail");
    if (detail) detail.setAttribute("d", data.detail || "");
    loadCanvasView(currentView);
    loadModel(key);
    syncSummary();
  }

  function setGarmentColor(color) {
    currentColor = color;
    const path = $("garmentPath");
    if (path) path.style.fill = color;
    if ($("customGarmentColor")) $("customGarmentColor").value = normalizeHex(color);
    document.querySelectorAll(".swatch").forEach((b) => b.classList.toggle("active", (b.dataset.color || "").toLowerCase() === color.toLowerCase()));
    if (modelRoot) modelRoot.traverse((obj) => { if (obj.isMesh && obj.material) applyColorToMaterial(obj.material, color); });
    scheduleSync();
  }

  function addText() {
    const text = $("designText").value.trim() || "YOUR TEXT";
    const obj = new fabric.Textbox(text, {
      left: 150,
      top: 190,
      width: 170,
      fontSize: Number($("fontSize").value) || 42,
      fill: $("textColor").value || "#d9b56d",
      fontFamily: $("fontFamily").value || "Georgia",
      fontWeight: "bold",
      textAlign: "center"
    });
    activeCanvas.add(obj).setActiveObject(obj);
    activeCanvas.renderAll();
    scheduleSync();
  }

  function addLine() {
    const line = new fabric.Line([120, 250, 330, 250], {
      stroke: $("textColor").value || "#d9b56d",
      strokeWidth: 6,
      strokeLineCap: "round"
    });
    activeCanvas.add(line).setActiveObject(line);
    activeCanvas.renderAll();
    scheduleSync();
  }

  function deleteSelected() {
    const obj = activeCanvas.getActiveObject();
    if (!obj) return;
    if (obj.type === "activeSelection") obj.getObjects().forEach((o) => activeCanvas.remove(o));
    else activeCanvas.remove(obj);
    activeCanvas.discardActiveObject();
    activeCanvas.renderAll();
    scheduleSync();
  }

  function duplicateSelected() {
    const obj = activeCanvas.getActiveObject();
    if (!obj) return;
    obj.clone((cloned) => {
      cloned.set({ left: obj.left + 18, top: obj.top + 18 });
      activeCanvas.add(cloned).setActiveObject(cloned);
      activeCanvas.renderAll();
      scheduleSync();
    });
  }

  function updateControlsFromObject() {
    const obj = activeCanvas.getActiveObject();
    if (!obj) return;
    if (obj.type === "textbox" || obj.type === "text") {
      $("designText").value = obj.text || "";
      $("textColor").value = normalizeHex(obj.fill || "#d9b56d");
      $("fontSize").value = Math.round(obj.fontSize || 42);
      $("fontFamily").value = obj.fontFamily || "Georgia";
    }
    syncSummary();
  }

  function applyTextControls() {
    const obj = activeCanvas.getActiveObject();
    if (!obj) return;
    if (obj.type === "textbox" || obj.type === "text") {
      obj.set({
        text: $("designText").value || obj.text,
        fill: $("textColor").value,
        fontSize: Number($("fontSize").value) || obj.fontSize,
        fontFamily: $("fontFamily").value || obj.fontFamily
      });
    } else if (obj.type === "line") {
      obj.set({ stroke: $("textColor").value });
    }
    activeCanvas.renderAll();
    scheduleSync();
  }

  function handleLogoUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      fabric.Image.fromURL(reader.result, (img) => {
        img.set({ left: 155, top: 160, scaleX: 0.32, scaleY: 0.32, cornerStyle: "circle" });
        if (img.width > 220) img.scaleToWidth(180);
        activeCanvas.add(img).setActiveObject(img);
        activeCanvas.renderAll();
        scheduleSync();
      }, { crossOrigin: "anonymous" });
    };
    reader.readAsDataURL(file);
  }

  function bringFront() { const o = activeCanvas.getActiveObject(); if (o) { o.bringToFront(); activeCanvas.renderAll(); scheduleSync(); } }
  function sendBack() { const o = activeCanvas.getActiveObject(); if (o) { o.sendToBack(); activeCanvas.renderAll(); scheduleSync(); } }
  function clearView() { activeCanvas.clear(); savedJson[currentView] = null; activeCanvas.renderAll(); scheduleSync(); }
  function clearAll() { savedJson = { front: null, back: null, side: null }; activeCanvas.clear(); activeCanvas.renderAll(); scheduleSync(); }

  function quoteTotal() {
    const key = $("productType").value;
    const qty = Math.max(1, Number($("quantity").value) || 1);
    return qty * (PRODUCT_DATA[key]?.base || 25);
  }

  function syncSummary() {
    const data = PRODUCT_DATA[currentProduct] || PRODUCT_DATA.tshirt;
    if ($("sumProduct")) $("sumProduct").textContent = data.name;
    if ($("sumColor")) $("sumColor").textContent = currentColor;
    if ($("sumSize")) $("sumSize").textContent = $("sizeSelect").value;
    if ($("sumQty")) $("sumQty").textContent = $("quantity").value;
    if ($("sumView")) $("sumView").textContent = currentView.charAt(0).toUpperCase() + currentView.slice(1);
    if ($("sumDesign")) $("sumDesign").textContent = activeCanvas ? activeCanvas.getObjects().length : 0;
    if ($("quoteTotal")) $("quoteTotal").textContent = `$${quoteTotal().toLocaleString()}`;
    updateQuoteLink();
  }

  function updateQuoteLink() {
    const data = PRODUCT_DATA[currentProduct] || PRODUCT_DATA.tshirt;
    const subject = encodeURIComponent(`Custom Apparel Quote - ${data.name}`);
    const body = encodeURIComponent(`Hello, I want a custom apparel quote.\n\nProduct: ${data.name}\nView: ${currentView}\nColor: ${currentColor}\nSize: ${$("sizeSelect").value}\nQuantity: ${$("quantity").value}\nEstimated Total: $${quoteTotal()}\n\nI have created a design in the 3D designer.`);
    if ($("requestQuote")) $("requestQuote").href = `mailto:invergodesign@gmail.com?subject=${subject}&body=${body}`;
  }

  function saveDesign() {
    saveCurrentView();
    const payload = { product: currentProduct, color: currentColor, size: $("sizeSelect").value, quantity: $("quantity").value, views: savedJson, savedAt: new Date().toISOString() };
    localStorage.setItem("collegeNGreekDesign", JSON.stringify(payload));
    const notice = $("savedNotice");
    if (notice) { notice.classList.add("show"); setTimeout(() => notice.classList.remove("show"), 2200); }
  }

  async function downloadPng() {
    if (!renderer || !scene || !camera || !modelRoot) {
      alert('3D model is still loading. Please wait a moment and try again.');
      return;
    }

    const productName = (PRODUCT_DATA[currentProduct] || PRODUCT_DATA.tshirt).name;
    const filename = `${productName.replace(/[^a-z0-9]/gi, '-')}-${currentView}-3d-design.png`;
    const button = $("downloadPng");
    const oldText = button?.textContent;
    if (button) {
      button.disabled = true;
      button.textContent = 'Preparing PNG...';
    }

    const originalSize = new THREE.Vector2();
    renderer.getSize(originalSize);
    const originalPixelRatio = renderer.getPixelRatio();
    const originalAspect = camera.aspect;

    const EXPORT_W = 1400;
    const EXPORT_H = 1400;
    let imageURL = null;

    try {
      renderer.setPixelRatio(1);
      renderer.setSize(EXPORT_W, EXPORT_H, false);
      camera.aspect = EXPORT_W / EXPORT_H;
      camera.updateProjectionMatrix();
      updateCameraForView(currentView);

      await syncDecalToModel({ waitForTexture: true });
      renderer.render(scene, camera);
      await new Promise(resolve => requestAnimationFrame(resolve));
      renderer.render(scene, camera);

      imageURL = renderer.domElement.toDataURL('image/png', 1.0);
    } catch(e) {
      console.error('WebGL toDataURL failed:', e);
      alert('Could not capture the 3D image. Please run the site through Live Server/local hosting, not file://.');
    } finally {
      renderer.setPixelRatio(originalPixelRatio);
      renderer.setSize(originalSize.x, originalSize.y, false);
      camera.aspect = originalAspect || (originalSize.x / Math.max(originalSize.y, 1));
      camera.updateProjectionMatrix();
      updateCameraForView(currentView);
      renderer.render(scene, camera);
      if (button) {
        button.disabled = false;
        button.textContent = oldText || 'Download PNG';
      }
    }

    if (!imageURL) return;

    const link = document.createElement('a');
    link.download = filename;
    link.href = imageURL;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  function normalizeHex(value) {
    if (!value) return "#d9b56d";
    if (String(value).startsWith("#")) return value;
    const c = new THREE.Color(value);
    return `#${c.getHexString()}`;
  }

  function bindEvents() {
    $("addTextBtn")?.addEventListener("click", addText);
    $("addLineBtn")?.addEventListener("click", addLine);
    $("deleteBtn")?.addEventListener("click", deleteSelected);
    $("duplicateBtn")?.addEventListener("click", duplicateSelected);
    $("bringFrontBtn")?.addEventListener("click", bringFront);
    $("sendBackBtn")?.addEventListener("click", sendBack);
    $("clearViewBtn")?.addEventListener("click", clearView);
    $("clearAllBtn")?.addEventListener("click", clearAll);
    $("downloadPng")?.addEventListener("click", downloadPng);
    $("logoUpload")?.addEventListener("change", handleLogoUpload);
    $("productType")?.addEventListener("change", (e) => switchProduct(e.target.value));
    $("quantity")?.addEventListener("input", syncSummary);
    $("sizeSelect")?.addEventListener("change", syncSummary);
    $("designText")?.addEventListener("input", applyTextControls);
    $("textColor")?.addEventListener("input", applyTextControls);
    $("fontSize")?.addEventListener("input", applyTextControls);
    $("fontFamily")?.addEventListener("change", applyTextControls);
    $("customGarmentColor")?.addEventListener("input", (e) => setGarmentColor(e.target.value));
    document.querySelectorAll(".swatch").forEach((b) => b.addEventListener("click", () => setGarmentColor(b.dataset.color)));
    document.querySelectorAll(".view-btn").forEach((b) => b.addEventListener("click", () => switchView(b.dataset.view)));
  }

  document.addEventListener("DOMContentLoaded", () => {
    initCanvas();
    try {
      initThree();
    } catch (err) {
      console.error("3D init failed, but 2D tools will still work:", err);
      const note = $("modelNote");
      if (note) note.textContent = "3D engine did not load. Check internet/CDN, but 2D design buttons still work.";
    }
    bindEvents();
    setGarmentColor("#111111");
    switchProduct("tshirt");
    syncSummary();
  });
})();
