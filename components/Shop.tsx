'use client'

import Link from 'next/link'
import { useSyncExternalStore } from 'react'
import { points } from '@/lib/copy'
import { EMPTY_SHOP, readShop, subscribeShop, type ShopState } from '@/lib/shop'
import { usePrivacy } from './Privacy'

const serverShop = () => EMPTY_SHOP

export function useShopPersistence() {
  const { ready, storageAvailable, choices } = usePrivacy()
  return ready && storageAvailable && (choices.stats || choices.player)
}

export function useShop(): ShopState {
  const persist = useShopPersistence()
  return useSyncExternalStore(subscribeShop, () => readShop(persist), serverShop)
}

type ShopButtonProps = {
  onNavigate?: () => void
  from?: 'party'
  initialTab?: 'gear' | 'traps' | 'powerups'
  disabled?: boolean
  label?: string
  subtitle?: string
  className?: string
}

export function ShopButton({ from, initialTab, disabled, label = 'Shop', subtitle, className, onNavigate }: ShopButtonProps) {
  const shop = useShop()
  const params = new URLSearchParams()
  if (from) params.set('from', from)
  if (initialTab) params.set('tab', initialTab)
  const query = params.toString()
  const href = query ? `/shop?${query}` : '/shop'
  const classes = `daily-return shop-trigger${className ? ` ${className}` : ''}`
  const bag = (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 9h14l-1.5 11h-11Z" fill="#fff4cf" />
      <path d="M9 9V6.5a3 3 0 0 1 6 0V9" />
    </svg>
  )
  const body = (
    <>
      {bag}
      {subtitle ? (
        <span className="shop-trigger-copy">
          <strong>{label}</strong>
          <small>{subtitle}</small>
        </span>
      ) : (
        <span>{label}</span>
      )}
      <span className="heat-pill" aria-label={disabled ? `${shop.rage} Heat` : undefined} aria-hidden={!disabled || undefined}>
        🔥 {points(shop.rage)}
      </span>
    </>
  )

  if (disabled) {
    return (
      <span className={classes} aria-disabled="true">
        {body}
      </span>
    )
  }

  return (
    <Link className={classes} href={href} onNavigate={onNavigate} aria-label={`Conrad's Legit Shop (${shop.rage} Heat)`}>
      {body}
    </Link>
  )
}
