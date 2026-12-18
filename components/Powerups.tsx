import { useRef } from 'react'
import { SHOP_POWERUPS, type PowerupId, type ShopState } from '@/lib/shop'
import { Mark } from './Menu'
import { ShopButton } from './Shop'

type Props = {
  inventory: ShopState['powerups']
  disabled: boolean
  hiddenLie: boolean
  prank: boolean
  serum: boolean
  actions: Record<PowerupId, () => void>
}

export function Powerups({ inventory, disabled, hiddenLie, prank, serum, actions }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const count = inventory.truth + inventory.serum + inventory.shield
  const available = { truth: hiddenLie, serum, shield: prank }
  const helps = {
    truth: 'Reveal the lie in a dashed row.',
    serum: serum ? 'Block lies for up to two guesses.' : 'No more lies to block.',
    shield: 'Stop an active typing trick.',
  }
  return (
    <>
      <button type="button" className="powerups-trigger" aria-haspopup="dialog" disabled={disabled}
        onClick={() => dialog.current?.showModal()}>
        <Mark name="bolt" /> Power-ups{count > 0 && <b>{count}</b>}
      </button>
      <dialog ref={dialog} className="round-tools" aria-labelledby="powerups-title">
        <button className="link close" type="button" aria-label="Close power-ups" onClick={() => dialog.current?.close()}>
          <Mark name="close" />
        </button>
        <h2 id="powerups-title">Power-ups</h2>
        <ul>
          {SHOP_POWERUPS.map(({ name, id }) => (
            <li key={id}>
              <span><strong>{name} × {inventory[id]}</strong>{helps[id]}</span>
              <button type="button" disabled={disabled || !inventory[id] || !available[id]}
                aria-label={`Use ${name}`} onClick={() => { dialog.current?.close(); actions[id]() }}>Use</button>
            </li>
          ))}
        </ul>
        <ShopButton initialTab="powerups" />
      </dialog>
    </>
  )
}
