'use client'

import { useRef, useState } from 'react'
import { Norm } from './Norm'

/** Export only the selected aggregate. Never capture the dashboard, other
 * guesses, names or editor controls in a post. */
export function WordPoster({ word, count, asOf }: { word: string; count: number; asOf: number }) {
  const portrait = useRef<HTMLDivElement>(null)
  const [failed, setFailed] = useState(false)
  const label = word.toUpperCase()
  const total = count.toLocaleString('en-US')
  async function download() {
    setFailed(false)
    try {
      const svg = portrait.current!.querySelector('svg')!.cloneNode(true) as SVGSVGElement
      svg.setAttribute('width', '420')
      svg.setAttribute('height', '485')
      const norm = new Image()
      norm.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg))
      await Promise.all([norm.decode(), document.fonts.ready])
      const image = document.createElement('canvas')
      image.width = 1080
      image.height = 1920
      const ctx = image.getContext('2d')!
      ctx.fillStyle = '#ffda59'
      ctx.fillRect(0, 0, 1080, 1920)
      ctx.fillStyle = '#efa62c'
      for (let x = 0; x < 1080; x += 30) for (let y = 0; y < 1920; y += 30) {
        ctx.beginPath()
        ctx.arc(x, y, 3, 0, 2 * Math.PI)
        ctx.fill()
      }
      ctx.textAlign = 'center'
      ctx.lineJoin = 'round'
      const ink = '#271d1b'
      const font = getComputedStyle(document.body).fontFamily
      function text(line: string, y: number, size: number, color = ink) {
        ctx.font = '800 ' + size + 'px ' + font
        if (color !== ink) {
          ctx.strokeStyle = ink
          ctx.lineWidth = size * 0.12
          ctx.strokeText(line, 540, y + 6, 960)
          ctx.strokeText(line, 540, y, 960)
        }
        ctx.fillStyle = color
        ctx.fillText(line, 540, y, 960)
      }
      text('Angry Words', 284, 110, '#fffaf2')
      text('In the last 48 hours', 468, 69)
      text('you guessed', 555, 69)
      text(label, 808, 236, '#ee3928')
      text(total, 1055, 204, 'white')
      text(count === 1 ? 'time.' : 'times.', 1160, 90)
      ctx.drawImage(norm, 330, 1200)
      text('48 hours ending ' + new Date(asOf).toISOString().slice(0, 16).replace('T', ' ') + ' UTC', 1770, 34)
      const link = document.createElement('a')
      link.download = 'angry-words-' + word + '.png'
      link.href = image.toDataURL('image/png')
      link.click()
    } catch { setFailed(true) }
  }
  return <div className="poster">
    <div ref={portrait}><Norm rage={3} look="smug" /></div>
    <div><strong>{label}</strong><p>{total} {count === 1 ? 'guess' : 'guesses'}</p>
      <button onClick={download}>Save story PNG</button>
      {failed && <p role="alert">Couldn’t create the image. Try again.</p>}
    </div>
  </div>
}
