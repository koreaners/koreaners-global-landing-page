'use client'
// 리소스 역산 카드(인혁 261202 「카드 클릭하면 보이게」): 카드를 누르면 그 값의 계산 과정을 카드 아래 전체 폭 상자로. 다시 누르면 닫힘
import { useState, type ReactNode } from 'react'

export function ReverseTiles({ tiles }: { tiles: [string, string, string, ReactNode][] }) {
  const [open, setOpen] = useState<number | null>(null)
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {tiles.map(([k, v, note], i) => (
          <button key={k} type="button" aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)} className={`flex cursor-pointer flex-col gap-2 rounded-xl border bg-neutral-900 p-4 text-left hover:bg-neutral-800/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300 ${open === i ? 'border-neutral-600' : 'border-neutral-800'}`}>
            <span className="text-xs text-neutral-400">{k}</span>
            <span className="text-2xl font-semibold tabular-nums text-neutral-50">{v}</span>
            <span className="mt-auto text-xs text-neutral-500">{note}</span>
          </button>
        ))}
      </div>
      {open == null ? (
        <p className="text-xs text-neutral-500">카드를 누르면 계산 과정</p>
      ) : (
        <div id="reverse-steps" className="space-y-2 rounded-xl border border-neutral-800 bg-neutral-900 p-4 text-sm text-neutral-300">
          <p className="text-xs text-neutral-400">{tiles[open][0]} 계산 과정</p>
          {tiles[open][3]}
        </div>
      )}
    </div>
  )
}
