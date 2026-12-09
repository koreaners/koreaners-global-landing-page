'use client'

import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { useLocale } from '@/contexts/locale-context'
import { getTranslation } from '@/lib/translations'
import { ShaderBackdrop } from '@/components/ui/shader-backdrop'

/** shaderSeed 를 넘기면 CTA 밴드 배경에 라이브 셰이더 레이어(cta variant)를 얹는다. */
export function MarketingCTA({ shaderSeed }: { shaderSeed?: number }) {
  const { locale } = useLocale()
  const t = (key: Parameters<typeof getTranslation>[1]) => getTranslation(locale, key)
  return (
    <section
      className="relative overflow-hidden mt-12 sm:mt-16 py-10 sm:py-14 px-4 sm:px-6 lg:px-24 rounded-[var(--radius)] border border-[var(--border)] bg-card"
      aria-label={t('marketingCtaButton')}
    >
      {typeof shaderSeed === 'number' && <ShaderBackdrop variant="cta" seed={shaderSeed} />}
      <div className="container mx-auto max-w-7xl relative z-10">
        <div className="max-w-2xl mx-auto text-center space-y-5 sm:space-y-6">
        <h2 className="text-xl sm:text-2xl md:text-3xl font-bold text-white leading-tight break-keep">
          {t('marketingCtaTitle')}
        </h2>
        <div className="text-sm sm:text-base text-[#A8A29E] leading-relaxed break-keep space-y-3">
          <p className="font-semibold text-white">
            {t('marketingCtaP1')}
          </p>
          <p>
            {t('marketingCtaP2')}
          </p>
        </div>
        <div className="pt-2 text-center">
          <Link href="/contact" className="inline-block">
            <Button
              className="px-12 py-6 text-lg font-bold gradient-warm text-[#1C1917] rounded-[var(--radius-sm)] hover:opacity-90 hover:scale-[1.02] hover:shadow-lg hover:shadow-[#FF4500]/20 transition-all duration-300"
            >
              {t('marketingCtaButton')}
            </Button>
          </Link>
        </div>
      </div>
      </div>
    </section>
  )
}
