import { GamePage } from '@/components/GamePage'
import { Game } from '@/components/Game'
import { toView } from '@/lib/game'
import { loadGame } from '@/lib/session'

export const dynamic = 'force-dynamic'

export default async function Page({ searchParams }: { searchParams: Promise<{ menu?: string }> }) {
  const { menu } = await searchParams
  const game = await loadGame()
  return (
    <GamePage>
      <Game key={game.id} start={toView(game)} initialMenu={menu === '1'} />
    </GamePage>
  )
}
