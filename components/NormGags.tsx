import './norm-gags.css'

/** Catching the lie sends him head over heels. Stars appear as he lands. */
export function Stars() {
  return (
    <g className="dizzy-stars" transform="translate(100 30)">
      <path strokeWidth="2.8" d="M-58-3C-38-12 58-11 61 0Q62 8 13 10M-6 10Q-49 10-61 3" />
      {['#ffc441', '#fff389', '#ffac30'].map(fill => (
        <path key={fill} className="orbit-star" fill={fill} strokeWidth="3.5"
          d="M0-12L4-4 13-3 7 3 9 12 0 7-9 12-7 3-13-3-4-4Z" />
      ))}
    </g>
  )
}
