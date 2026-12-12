import type { Look } from '@/lib/types'

// Shared by the portrait, the face texture and the sculpted pieces. Coordinates are
// in the original drawing's 200-unit square, with the origin in the upper left.
export const INK = '#241b18'
export const HAIR = '#3b2a22'
export const SKIN = '#f2c29b'
export const FLUSH = '#d8382b'

const JAW = [0, 0, 5, 10, 16, 22, 28]
const BROW_ENDS = [65, 63, 59, 54, 49, 45, 38]
export const BROW_MIDDLE = [68, 73, 77, 80, 82, 83, 84]

export function expression(rage: number, look: Look = 'mad') {
  const mad = look === 'mad'
  const mood = mad ? rage : Math.min(rage, 2)
  const jaw = mad ? JAW[mood] : { happy: 14, laughing: 24, smug: 8 }[look]
  const skin = mood >= 4 ? FLUSH : SKIN
  const up = look === 'happy' || look === 'laughing'
  const end = BROW_ENDS[mood]
  const brow = mad ? [end, end, BROW_MIDDLE[mood]] : { happy: [52, 52, 54], laughing: [50, 50, 70], smug: [66, 46, 70] }[look]
  return { mad, mood, jaw, skin, up, brow }
}

export const mustachePath = (up: boolean) => up
  ? 'M100 121C88 114 66 122 48 108 48 128 62 140 80 139 89 138 95 136 100 131 105 136 111 138 120 139 138 140 152 128 152 108 134 122 112 114 100 121Z'
  : 'M100 119C88 112 60 114 49 138 60 144 66 136 73 141 82 146 93 142 100 133 107 142 118 146 127 141 134 136 140 144 151 138 140 114 112 112 100 119Z'

export const hairPath = 'M58 56C52 56 47 59 45 63 41 62 38 64 37 67 40 68 42 70 42 73 39 74 37 77 37 80 40 80 43 81 44 84 43 86 44 88 47 88 52 88 55 84 56 79 58 72 59 64 58 56Z'
