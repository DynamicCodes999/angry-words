import './norm-steam.css'

function Billow() {
  return (
    <>
      <path d="M-16 6C-25 4-24-9-15-10Q-12-19-3-15C4-23 15-16 15-9
        C26-8 26 6 16 8Q13 17 3 14C-4 20-16 15-16 6Z" />
      <path fill="#f2d9bb" stroke="none" d="M-20-4Q-21 3-13 2Q-10 12-2 8Q8 14 12 5Q19 6 21-2
        Q21 5 14 6Q12 15 2 11C-6 18-15 11-14 5Q-21 3-20-4Z" />
    </>
  )
}

/** The nozzle stays on the ear while each new cloud breaks free. */
function EarJet({ hot }: { hot: boolean }) {
  return (
    <>
      {hot && <g className="steam-curl" strokeWidth="2.6"><Billow /></g>}
      <g className="ear-jet">
        <path d="M-1 3Q-14-5-17-19C-26-19-29-30-22-35C-24-46-11-51-5-43
          C4-44 7-33 1-29Q1-23-8-21Q-7-10 4-3Z" />
        <path stroke="none" fill="#f2d9bb" d="M-24-29Q-20-21-13-26Q-10-21-2-29
          Q-2-24-10-23Q-10-12-3-5Q-15-15-15-21Q-23-21-24-29Z" />
      </g>
      <g className="steam-cloud">
        <path d="M-9 7C-18 5-17-6-10-7C-8-16 5-16 8-8C17-8 19 4 10 7C7 14-6 15-9 7Z" />
        <path stroke="none" fill="#f2d9bb" d="M-13-1Q-10 4-5 2Q-2 10 7 5Q12 5 13-1
          Q15 4 9 5Q3 16-8 5Q-13 4-13-1Z" />
      </g>
      <g className="steam-cloud steam-backdraft">
        <path d="M-12 2C-17-6-8-12-3-9C4-16 16-8 12-1C18 6 9 13 3 9C-3 16-15 10-12 2Z" />
        <path stroke="none" fill="#f2d9bb" d="M-11 3Q-6 9 1 5Q9 9 12 2Q12 10 3 7Q-7 14-11 3Z" />
      </g>
    </>
  )
}

export function NormSteam({ mood }: { mood: number }) {
  const size = mood === 3 ? .78 : mood === 4 ? .97 : mood === 5 ? 1.11 : 1.2
  return (
    <g className="steam" data-heat={mood} fill="#fffdf7" stroke="#37211c" strokeWidth="3.8">
      <g className="steam-left" transform={`translate(35 92) scale(${size})`}>
        <EarJet hot={mood >= 5} />
      </g>
      <g className="steam-right" transform={`translate(165 92) scale(-${size} ${size})`}>
        <EarJet hot={mood >= 5} />
      </g>
    </g>
  )
}
