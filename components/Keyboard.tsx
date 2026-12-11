import type { Mark, Row } from '@/lib/types'

type Props = { rows: Row[]; dropped: boolean; onPress: (key: string) => void }

/** Dropping it puts the keys in the wrong order. Real keyboards are not affected. */
export function Keyboard({ rows, dropped, onPress }: Props) {
  const marks = bestMarks(rows)
  const layout = (dropped ? DROPPED : NORMAL).split('/').map((row) => row.split(' '))
  return (
    <div className="keyboard" role="group" aria-label="Keyboard" data-dropped={dropped ? '' : undefined}>
      {layout.map((keys) => (
        <div className="keys" key={keys.join()}>
          {keys.map((key) => (
            <button
              key={key}
              type="button"
              className="key"
              data-mark={marks.get(key)}
              data-wide={key.length > 1 ? '' : undefined}
              // Keeps focus off the key, so Enter on a real keyboard submits instead of typing it again.
              onPointerDown={(event) => event.preventDefault()}
              onClick={() => onPress(key)}
            >
              {key}
            </button>
          ))}
        </div>
      ))}
    </div>
  )
}

const NORMAL = 'q w e r t y u i o p/a s d f g h j k l/enter z x c v b n m delete'
const DROPPED = 'a b c d e f g h i j/k l m n o p q r s/delete t u v w x y z enter'

function bestMarks(rows: Row[]) {
  const best = new Map<string, Mark>()
  for (const wanted of ['miss', 'near', 'hit'] as const) {
    for (const { word, marks } of rows) {
      marks.forEach((mark, i) => mark === wanted && best.set(word[i], mark))
    }
  }
  return best
}
