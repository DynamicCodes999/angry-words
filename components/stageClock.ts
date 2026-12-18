/** Keep the fractional part of a display refresh between paints. Measuring
 * from the last paint instead would round a 30 fps target down to 20 fps
 * on a 60 Hz screen whenever the second callback is a fraction early. */
export function stageClock() {
  let deadline = -Infinity
  return (stampMs: number, intervalMs: number, force = false) => {
    if (!force && stampMs + 0.5 < deadline) return false
    // Never repay missed frames after a stall or a trip to another tab.
    if (force || stampMs - deadline >= intervalMs) deadline = stampMs
    deadline += intervalMs
    return true
  }
}
