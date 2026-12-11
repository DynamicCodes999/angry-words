import { AdSlot } from '@/components/AdSlot'
import { Game } from '@/components/Game'
import { toView } from '@/lib/game'
import { loadGame } from '@/lib/session'

export default async function Page() {
  return (
    <div className="page">
      <AdSlot place="top" />
      <AdSlot place="left" />
      <Game start={toView(await loadGame())} />
      <AdSlot place="right" />
      <AdSlot place="bottom" />
    </div>
  )
}
