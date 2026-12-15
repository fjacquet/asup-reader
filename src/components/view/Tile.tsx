import type { Tile as TileModel } from '@engines/views/types'
import { TONE_VAR } from './tone'

export function Tile({ tile }: { tile: TileModel }) {
  const body = (
    <>
      <div className="text-xl font-semibold leading-tight" style={{ color: TONE_VAR[tile.tone] }}>
        {tile.value}
      </div>
      <div className="text-[10px] font-medium uppercase tracking-wide text-sub">{tile.label}</div>
    </>
  )
  const cls = 'block rounded-lg border border-track bg-card px-3 py-2'
  return tile.link ? (
    <a href={`#${tile.link}`} className={`${cls} transition hover:shadow-md`}>
      {body}
    </a>
  ) : (
    <div className={cls}>{body}</div>
  )
}
