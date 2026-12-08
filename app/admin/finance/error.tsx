'use client'

// 재무 화면 렌더 중 예외가 나면 앱 기본 오류 화면 대신 이 상자(오류 내용은 서버 로그, 화면엔 번호만)
export default function FinanceError({ error, reset }: { error: Error & { digest?: string }; reset?: () => void }) {
  return (
    <div className="space-y-2 rounded-xl border border-red-900 bg-red-950/40 p-6">
      <h1 className="text-base font-semibold text-red-300">재무 화면을 그리지 못했습니다</h1>
      {error.digest && <p className="text-xs text-neutral-500">오류 번호 {error.digest}</p>}
      {reset && <button type="button" onClick={reset} className="rounded-md bg-neutral-800 px-3 py-1 text-sm text-neutral-200 hover:bg-neutral-700">다시 시도</button>}
    </div>
  )
}
