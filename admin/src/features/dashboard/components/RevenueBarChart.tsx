import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipContentProps } from 'recharts'
import type { NameType, ValueType } from 'recharts/types/component/DefaultTooltipContent'
import { formatMoney } from '../../../utils/format'
import { CHART_COLORS, formatCompactMoney, type ChartDatum } from '../logic'

function ChartTooltip({ active, payload }: TooltipContentProps<ValueType, NameType>) {
  const datum = active ? (payload?.[0]?.payload as ChartDatum | undefined) : undefined
  if (!datum) return null
  return (
    <div className="rounded-sm border border-nude bg-brand-white px-3 py-2 text-xs shadow-md">
      <p className="font-medium text-charcoal">{datum.longLabel}</p>
      <p className="mt-0.5 text-charcoal">{formatMoney(datum.revenue)}</p>
      <p className="text-muted">
        {datum.orders} {datum.orders === 1 ? 'order' : 'orders'}
      </p>
    </div>
  )
}

/** Revenue per bucket as plain charcoal bars. Colours are hex because SVG attributes cannot read Tailwind tokens. */
export default function RevenueBarChart({ data }: { data: ChartDatum[] }) {
  return (
    <ResponsiveContainer width="100%" height={280} initialDimension={{ width: 640, height: 280 }}>
      <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
        <CartesianGrid vertical={false} stroke={CHART_COLORS.nude} strokeOpacity={0.5} />
        <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: CHART_COLORS.nude }} tick={{ fill: CHART_COLORS.muted, fontSize: 12 }} interval="preserveStartEnd" minTickGap={16} />
        <YAxis tickLine={false} axisLine={false} width={56} tickFormatter={formatCompactMoney} tick={{ fill: CHART_COLORS.muted, fontSize: 12 }} allowDecimals={false} />
        <Tooltip content={ChartTooltip} cursor={{ fill: CHART_COLORS.beige }} isAnimationActive={false} />
        <Bar dataKey="revenue" name="Revenue" fill={CHART_COLORS.charcoal} radius={[2, 2, 0, 0]} maxBarSize={40} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  )
}
