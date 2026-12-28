/** 그림마다 알파만 한 번 보관한다. 종이 밖의 흐린 그림자는 누르지 않는다. */
export function paperMask(image: ImageBitmap | HTMLImageElement, flipped: boolean) {
  const canvas = document.createElement('canvas')
  const w = 'naturalWidth' in image ? image.naturalWidth : image.width
  const h = 'naturalHeight' in image ? image.naturalHeight : image.height
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return () => false
  ctx.drawImage(image, 0, 0)
  const rgba = ctx.getImageData(0, 0, w, h).data
  const alpha = new Uint8Array(w * h)
  for (let i = 0; i < alpha.length; i++) alpha[i] = rgba[i * 4 + 3]
  canvas.width = canvas.height = 0
  return (x: number, y: number) => {
    if (x < 0 || x >= 1 || y < 0 || y >= 1) return false
    const row = Math.floor(y * h)
    return alpha[(flipped ? h - row - 1 : row) * w + Math.floor(x * w)] >= 128
  }
}
