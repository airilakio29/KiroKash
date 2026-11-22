// Shrinks a receipt photo before upload: phone photos are often 3-8 MB, and
// 1600 px on the long side is enough for the model to read printed text.
const MAX_SIDE = 1600;
const JPEG_QUALITY = 0.82;

async function loadBitmap(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch {
      // Fall through to <img> decoding (older Safari, unusual formats)
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function prepareReceiptImage(file) {
  if (!file || !file.type?.startsWith('image/')) {
    throw new Error('Please choose a photo of your receipt.');
  }

  let source;
  try {
    source = await loadBitmap(file);
  } catch {
    throw new Error("This photo format can't be read here. Try a JPEG or PNG.");
  }

  const width = source.width || source.naturalWidth;
  const height = source.height || source.naturalHeight;
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  if (typeof source.close === 'function') source.close();

  return canvas.toDataURL('image/jpeg', JPEG_QUALITY);
}
