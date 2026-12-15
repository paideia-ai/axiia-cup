import { useTranslate } from '../../i18n/language'
import { Crown } from 'lucide-react'
import { Link } from 'react-router-dom'

export function HighestWinRate(
  { value, agentID }: { value: string; agentID?: number | null },
) {
  const t = useTranslate()

  return (
    <div className='sortie-linked-record'>
      <span>
        <Crown size={14} />
        {t('全服最高胜率')}
      </span>
      <strong>{value}</strong>
      {agentID != null && (
        <Link
          className='sortie-record-link'
          to={`/agents/${agentID}/identity`}
          aria-label={t('全服最高胜率 {0}，查看智能体', value)}
          title={t('查看智能体')}
        />
      )}
    </div>
  )
}
