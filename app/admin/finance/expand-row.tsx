'use client'
import { useState } from 'react'

/** 운영 리소스 게이지 행 펼침(261129): 행을 누르거나 Enter/Space로 아래에 children(서버에서 그린 안건 표)을 열고 닫음. 펼침 표시는 head 안에서 group-aria-expanded 로 돌림 */
export function ExpandRow({ head, children }: { head: React.ReactNode; children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <div role="button" tabIndex={0} aria-expanded={open} onClick={() => setOpen(!open)}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen(!open) } }}
        className="group cursor-pointer rounded outline-none hover:bg-neutral-800/40 focus-visible:ring-1 focus-visible:ring-neutral-500">
        {head}
      </div>
      {open && <div className="pb-2 pt-1">{children}</div>}
    </>
  )
}
