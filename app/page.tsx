import { GameSchema } from '@/components/StructuredData'
import { pageMetadata } from '@/lib/seo'
import { GamePage } from '@/components/GamePage'
import { Game } from '@/components/Game'
import { toView } from '@/lib/game'
import { loadGame } from '@/lib/session'

export const metadata = pageMetadata('/')
export const dynamic = 'force-dynamic'

export default async function Page({ searchParams }: { searchParams: Promise<{ menu?: string }> }) {
  const { menu } = await searchParams
  const game = await loadGame()
  return (
    <GamePage>
      <GameSchema path="/" />
      <Game key={game.id} start={toView(game)} initialMenu={menu === '1'} />
    </GamePage>
  )
}
