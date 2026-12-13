import type { RoomSettings } from './roomSettings.ts'

// This is the entire public listing. Invite codes stay with the seated players.
export type PublicRoom = {
  listing: string
  host: string
  count: number
  settings: RoomSettings
  /** Average player rating for open Ranked lobbies. */
  rating?: number
}
