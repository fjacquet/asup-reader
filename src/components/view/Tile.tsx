import type { Tile as TileModel } from '@engines/views/types'
import { TONE_VAR } from './tone'

export function Tile({ tile }: { tile: TileModel }) {
  const body = (
    <>
      <div className="text-[9.5px] font-medium uppercase tracking-wide text-sub">{tile.label}</div>
      <div className="text-base font-semibold" style={{ color: TONE_VAR[tile.tone] }}>
        {tile.value}
      </div>
    </>
  )
  const cls = 'block rounded-lg border border-l-4 bg-card px-3 py-2'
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
