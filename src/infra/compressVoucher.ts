/** Hasta este tamaño el voucher se envía tal cual. */
export const COMPRESS_THRESHOLD_BYTES = 1024 * 1024
/** Lado mayor máximo tras comprimir: suficiente para leer una captura de una transferencia. */
export const MAX_VOUCHER_DIMENSION = 2000
export const VOUCHER_JPEG_QUALITY = 0.85

/**
 * Reduce el voucher antes de codificarlo en base64 (SPEC-005 §4): redimensiona a ≤ 2000 px y exporta a JPEG.
 * Si el archivo ya es liviano, si falla la decodificación o si el resultado no pesa menos, devuelve el original.
 */
export async function compressVoucher(file: File): Promise<File> {
  if (file.size <= COMPRESS_THRESHOLD_BYTES) return file
  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, MAX_VOUCHER_DIMENSION / Math.max(bitmap.width, bitmap.height))
    const width = Math.round(bitmap.width * scale)
    const height = Math.round(bitmap.height * scale)

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) return file
    // Un PNG con transparencia quedaría negro en JPEG: se pinta un fondo blanco.
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, width, height)
    context.drawImage(bitmap, 0, 0, width, height)
    bitmap.close()

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', VOUCHER_JPEG_QUALITY))
    if (!blob || blob.size >= file.size) return file
    return new File([blob], `${file.name.replace(/\.[^.]+$/, '')}.jpg`, { type: 'image/jpeg' })
  } catch {
    return file
  }
}
