const upload = document.getElementById("upload");
const canvas = document.getElementById("canvas");
const ctx = canvas.getContext("2d");

const resultEl = document.getElementById("result");
const errorEl = document.getElementById("error");
const colorBox = document.getElementById("colorBox");
const colorCode = document.getElementById("colorCode");

/* ---------- FaceMesh Setup ---------- */
const faceMesh = new FaceMesh({
  locateFile: (file) =>
    `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/${file}`,
});

faceMesh.setOptions({
  maxNumFaces: 1,
  refineLandmarks: true,
  minDetectionConfidence: 0.5,
});

faceMesh.onResults(onResults);

/* ---------- Image Upload ---------- */
upload.addEventListener("change", (e) => {
  resetUI();

  const file = e.target.files[0];
  if (!file) return;

  const img = new Image();
  img.src = URL.createObjectURL(file);

  img.onload = () => {
    canvas.width = img.width;
    canvas.height = img.height;
    ctx.drawImage(img, 0, 0);
    faceMesh.send({ image: img });
  };
});

/* ---------- Face Results ---------- */
function onResults(results) {
  if (!results.multiFaceLandmarks) {
    showError("No face detected. Please upload a clear photo.");
    return;
  }

  const landmarks = results.multiFaceLandmarks[0];

  // Face too small check
  const faceWidth =
    Math.abs(landmarks[234].x - landmarks[454].x) * canvas.width;

  if (faceWidth < 120) {
    showError("Face is too small in the image.");
    return;
  }

  const points = getSkinPoints(landmarks);
  const avgColor = getAverageSkinColor(points);

  displayColor(avgColor);
  classifyFitzpatrick(avgColor);
}

/* ---------- Skin Points (Forgiving) ---------- */
function getSkinPoints(lm) {
  const indices = [
    // Left cheek
    234, 93, 132, 58, 172,
    // Right cheek
    454, 323, 361, 288, 397,
    // Forehead
    10, 67, 109, 338, 297
  ];

  return indices.map(i => ({
    x: Math.floor(lm[i].x * canvas.width),
    y: Math.floor(lm[i].y * canvas.height)
  }));
}

/* ---------- Average Skin Color (5x5 sampling) ---------- */
function getAverageSkinColor(points) {
  let total = { r: 0, g: 0, b: 0 };
  let count = 0;

  points.forEach(p => {
    const size = 5;
    const data = ctx.getImageData(
      p.x - 2,
      p.y - 2,
      size,
      size
    ).data;

    for (let i = 0; i < data.length; i += 4) {
      total.r += data[i];
      total.g += data[i + 1];
      total.b += data[i + 2];
      count++;
    }
  });

  return {
    r: total.r / count,
    g: total.g / count,
    b: total.b / count,
  };
}

/* ---------- RGB → LAB (Lightness only) ---------- */
function rgbToLabL(r, g, b) {
  r /= 255; g /= 255; b /= 255;

  [r, g, b] = [r, g, b].map(v =>
    v > 0.04045 ? Math.pow((v + 0.055) / 1.055, 2.4) : v / 12.92
  );

  const y = r*0.2126 + g*0.7152 + b*0.0722;
  return y > 0.008856 ? (116 * Math.cbrt(y)) - 16 : 903.3 * y;
}

/* ---------- Fitzpatrick Classification ---------- */
function classifyFitzpatrick(rgb) {
  const L = rgbToLabL(rgb.r, rgb.g, rgb.b);
  let type;

  if (L > 85) type = "Type I – Very Fair";
  else if (L > 75) type = "Type II – Fair";
  else if (L > 65) type = "Type III – Medium";
  else if (L > 55) type = "Type IV – Olive";
  else if (L > 45) type = "Type V – Brown";
  else type = "Type VI – Dark Brown";

  resultEl.innerText = `Fitzpatrick Skin Type: ${type}`;
}

/* ---------- UI ---------- */
function displayColor({ r, g, b }) {
  const hex = rgbToHex(r, g, b);
  colorBox.style.background = hex;
  colorCode.innerText = hex.toUpperCase();
}

function rgbToHex(r, g, b) {
  return "#" + [r, g, b]
    .map(v => Math.round(v).toString(16).padStart(2, "0"))
    .join("");
}

function showError(msg) {
  errorEl.innerText = msg;
}

function resetUI() {
  resultEl.innerText = "";
  errorEl.innerText = "";
  colorBox.style.background = "transparent";
  colorCode.innerText = "—";
}
