import type { Tile as TileModel } from '@engines/views/types'
import { TONE_VAR } from './tone'

export function Tile({ tile }: { tile: TileModel }) {
  const body = (
    <>
      <div className="text-xs font-medium uppercase tracking-wide text-grey">{tile.label}</div>
      <div className="mt-1 text-2xl font-bold" style={{ color: TONE_VAR[tile.tone] }}>
        {tile.value}
      </div>
    </>
  )
  const cls = 'block rounded-lg border border-l-4 bg-white p-3 shadow-sm'
  const style = { borderLeftColor: TONE_VAR[tile.tone] }
  return tile.link ? (
    <a href={`#${tile.link}`} className={`${cls} transition hover:shadow-md`} style={style}>
      {body}
    </a>
  ) : (
    <div className={cls} style={style}>
      {body}
    </div>
  )
}
