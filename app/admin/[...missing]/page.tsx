import { redirect } from 'next/navigation'

// /admin 아래 없는 주소는 공개 404 대신 어드민 첫 화면으로(정적 경로가 먼저 매칭됨)
export default function AdminMissing() {
  redirect('/admin')
}
