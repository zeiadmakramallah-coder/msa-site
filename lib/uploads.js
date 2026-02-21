export function bytesToPartConfig(totalBytes, requestedPartSize) {
  const partSize = requestedPartSize || 10 * 1024 * 1024;
  const partCount = Math.max(1, Math.ceil(totalBytes / partSize));
  return {
    partSize,
    partCount,
  };
}

export function defaultPhotoVariants(keyBase) {
  return {
    thumb320: `${keyBase}/320.webp`,
    grid640: `${keyBase}/640.webp`,
    lightbox1280: `${keyBase}/1280.webp`,
    download2048: `${keyBase}/2048.jpg`,
  };
}
