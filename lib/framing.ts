/** Fit the rooftop into the free space between the HUD and the controls.
 * Width and height are CSS pixels after reserving space for Norm's speech. */
export function stageScale(width: number, height: number, count: number, playing: boolean) {
  const spanY = count >= 4 ? 613 : playing ? 610 : 546
  const scale = Math.min(width / (count < 4 ? 838 : 972), height / spanY)
  if (count !== 1 || playing || width > 660 || height < width) return { scale, spanY, offsetX: 0 }

  // In a tall, empty lobby the only seat is left of Norm. At the camera's
  // current pitch the widest wings extend 338 units left and 359 down.
  // Leave clearance below the wings and 60px above the hair for a long quip.
  const close = Math.min(width / 552, height / 620, (height - 120) / 450)
  if (close <= scale) return { scale, spanY, offsetX: 0 }

  // Pan just enough to keep the wing tips and fixed-size “You” tag in frame.
  return { scale: close, spanY, offsetX: Math.max(0, 380 * close - width / 2) }
}
