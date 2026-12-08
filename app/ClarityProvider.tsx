'use client'

import { useEffect } from 'react'
import Clarity from '@microsoft/clarity'

export default function ClarityProvider() {
  useEffect(() => {
    // 관리자 화면(/admin)은 내부 사용이라 기록하지 않음(GA와 같은 가드)
    if (!location.pathname.startsWith('/admin')) Clarity.init('vcdon3oki9')
  }, [])

  return null
}

