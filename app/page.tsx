import { GamePage } from '@/components/GamePage'
import { Game } from '@/components/Game'
import { toView } from '@/lib/game'
import { loadGame } from '@/lib/session'

export default async function Page() {
  const game = await loadGame()
  return (
    <GamePage>
      <Game key={game.id} start={toView(game)} />
    </GamePage>
  )
}
