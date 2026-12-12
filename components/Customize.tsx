'use client'

import { useRef, useState } from 'react'
import { preset, SHIRTS, STYLES, TONES, type Outfit } from '@/lib/outfit'
import { Mark } from './Menu'
import { Stage } from './Stage'

type Props = {
  outfit?: Outfit
  disabled: boolean
  onSave: (outfit: Outfit) => void
}

export const SAVED_OUTFIT = 'hot-head-outfit'

export function Customize({ outfit, disabled, onSave }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [draft, setDraft] = useState<Outfit>()
  const [back, setBack] = useState(false)

  function open() {
    setDraft(outfit ?? preset(0))
    setBack(false)
    dialog.current?.showModal()
    dialog.current?.focus()
  }

  function changeStyle(delta: number) {
    if (draft) setDraft({ ...draft, style: (draft.style + STYLES.length + delta) % STYLES.length })
  }

  return (
    <>
      <button className="link customize" type="button" onClick={open} disabled={disabled} aria-haspopup="dialog">
        <svg aria-hidden="true" viewBox="0 0 36 32" stroke="currentColor" strokeLinejoin="round" strokeWidth="2.4">
          <path fill={outfit ? SHIRTS[outfit.shirt][1] : '#ffbf21'} d="M12 2q6 8 12 0l10 6-4 9-5-2 1 14-18 1 1-15-5 2-3-9Z" />
          <path strokeWidth="1.3" fill="white" d="m17 10-5 8 4-1-1 7 8-10-5 1 3-5Z" />
        </svg>
        Customize player
      </button>
      <dialog className="closet" ref={dialog} onClose={() => setDraft(undefined)} tabIndex={-1} aria-label="Customize player">
        <button className="link close" type="button" aria-label="Cancel changes" onClick={() => dialog.current?.close()}>
          <Mark name="close" />
        </button>
        <h2>Your player</h2>
        {draft && <>
          <div className="fitting">
            <button type="button" aria-label="Previous style" onClick={() => changeStyle(-1)}><Mark name="back" /></button>
            <Stage rage={0} outfit={draft} back={back} />
            <button type="button" aria-label="Next style" onClick={() => changeStyle(1)}><Mark name="arrow" /></button>
          </div>
          <div className="style-name">
            <strong aria-live="polite">{STYLES[draft.style].name}</strong>
            <button type="button" className="link" onClick={() => setBack(!back)}>{back ? 'See front' : 'See back'}</button>
          </div>
          <Palette label="Skin tone" colors={TONES.map((tone, i) => ['Tone ' + (i + 1), tone])} selected={draft.tone}
            onSelect={(tone) => setDraft({ ...draft, tone })} />
          <Palette label="Jersey" colors={SHIRTS} selected={draft.shirt}
            onSelect={(shirt) => setDraft({ ...draft, shirt })} />
          <button className="primary command" type="button" disabled={disabled} onClick={() => {
            onSave(draft)
            dialog.current?.close()
          }}>Save player <Mark name="check" /></button>
        </>}
      </dialog>
    </>
  )
}

function Palette({ label, colors, selected, onSelect }: {
  label: string; colors: readonly (readonly [string, string])[]; selected: number; onSelect: (value: number) => void
}) {
  return (
    <fieldset className="palette">
      <legend>{label}</legend>
      {colors.map(([name, color], i) => (
        <label key={name} title={name}>
          <input type="radio" name={label} aria-label={name} checked={selected === i} onChange={() => onSelect(i)} />
          <span style={{ backgroundColor: color }}>{selected === i && <Mark name="check" />}</span>
        </label>
      ))}
    </fieldset>
  )
}
