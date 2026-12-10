import { useId, useState, type ReactNode } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { formatAmount } from '@/lib/format'
import { cn } from '@/lib/utils'

/**
 * Chart conventions (see the dataviz notes in the README): one hue per chart (the brand indigo,
 * validated for contrast on the card surface), thin columns with rounded data-ends, hairline
 * grid, values in text colours, a hover tooltip, and a table view so nothing is hover-only.
 */

const SERIES = 'var(--primary)'
const GRID = 'var(--border)'
const INK_SECONDARY = 'var(--muted-foreground)'

export function ChartCard({
  title,
  description,
  table,
  children,
  className,
}: {
  title: string
  description?: ReactNode
  /** The same data as a table, reachable without hovering. */
  table?: ReactNode
  children: ReactNode
  className?: string
}) {
  const [asTable, setAsTable] = useState(false)
  const id = useId()
  return (
    <Card className={cn('gap-4', className)}>
      <CardHeader className="flex flex-row items-start justify-between gap-4">
        <div className="space-y-1">
          <CardTitle id={id} className="text-base">
            {title}
          </CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </div>
        {table && (
          <button
            type="button"
            onClick={() => setAsTable((v) => !v)}
            aria-pressed={asTable}
            className="shrink-0 rounded-md px-2 py-1 text-xs font-medium text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            {asTable ? 'Show chart' : 'Show table'}
          </button>
        )}
      </CardHeader>
      <CardContent aria-labelledby={id}>{asTable ? table : children}</CardContent>
    </Card>
  )
}

interface ColumnDatum {
  key: string
  label: string
  value: number
  /** Extra rows for the tooltip, e.g. "3 items sold". */
  detail?: string
}

function ColumnTooltip({
  active,
  payload,
  unit,
}: {
  active?: boolean
  payload?: { payload: ColumnDatum }[]
  unit: string
}) {
  const datum = payload?.[0]?.payload
  if (!active || !datum) return null
  return (
    <div className="rounded-lg border bg-popover px-3 py-2 text-sm shadow-md">
      <p className="tabular font-semibold text-foreground">
        {formatAmount(datum.value)} {unit}
      </p>
      <p className="text-xs text-muted-foreground">{datum.label}</p>
      {datum.detail && <p className="text-xs text-muted-foreground">{datum.detail}</p>}
    </div>
  )
}

/** Value label on the peak column only (selective labelling). Recharts injects the geometry. */
function PeakLabel({
  data,
  peakKey,
  x = 0,
  y = 0,
  width = 0,
  index = -1,
}: {
  data: ColumnDatum[]
  peakKey: string | undefined
  x?: number | string
  y?: number | string
  width?: number | string
  index?: number
}) {
  const datum = data[index]
  if (!datum || datum.key !== peakKey) return null
  return (
    <text
      x={Number(x) + Number(width) / 2}
      y={Number(y) - 6}
      textAnchor="middle"
      fontSize={11}
      fontWeight={600}
      fill="var(--foreground)"
    >
      {formatAmount(datum.value)}
    </text>
  )
}

/** Single-series column chart. Only the peak column is labelled; the tooltip has the rest. */
export function ColumnChart({
  data,
  unit,
  tickEvery = 1,
  height = 220,
}: {
  data: ColumnDatum[]
  unit: string
  tickEvery?: number
  height?: number
}) {
  const peak = data.reduce((best, d) => (d.value > best ? d.value : best), 0)
  const peakKey = data.find((d) => d.value === peak && peak > 0)?.key
  return (
    <div style={{ height }} className="-ml-2" role="img" aria-label={`Column chart of ${unit}`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 20, right: 4, bottom: 0, left: 0 }} barCategoryGap={2}>
          <CartesianGrid vertical={false} stroke={GRID} strokeWidth={1} />
          <XAxis
            dataKey="key"
            tickFormatter={(_, i) => (i % tickEvery === 0 ? (data[i]?.label ?? '') : '')}
            interval={0}
            tickLine={false}
            axisLine={{ stroke: GRID }}
            tick={{ fill: INK_SECONDARY, fontSize: 11 }}
            height={24}
          />
          <YAxis
            allowDecimals={false}
            tickLine={false}
            axisLine={false}
            width={44}
            tick={{ fill: INK_SECONDARY, fontSize: 11 }}
            tickFormatter={(v: number) =>
              v >= 10_000 ? `${Math.round(v / 1000)}K` : formatAmount(v)
            }
          />
          <Tooltip
            cursor={{ fill: 'var(--muted)', opacity: 0.6 }}
            content={<ColumnTooltip unit={unit} />}
            isAnimationActive={false}
          />
          <Bar
            dataKey="value"
            fill={SERIES}
            radius={[4, 4, 0, 0]}
            maxBarSize={24}
            animationDuration={400}
          >
            <LabelList dataKey="value" content={<PeakLabel data={data} peakKey={peakKey} />} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

/**
 * Ranked horizontal bars (largest first) on one baseline, value at the tip. Used for part-to-whole
 * questions where the parts are compared with each other. `marker` lets a row carry an identity
 * swatch (e.g. a team colour) beside its name — the bar itself stays in the series hue.
 */
export function RankedBars({
  rows,
  formatValue = formatAmount,
}: {
  rows: { key: string; label: string; value: number; marker?: ReactNode; detail?: string }[]
  formatValue?: (v: number) => string
}) {
  const max = Math.max(1, ...rows.map((r) => r.value))
  return (
    <ul className="space-y-3">
      {rows.map((row) => (
        <li
          key={row.key}
          className="group grid grid-cols-[minmax(6rem,9rem)_1fr] items-center gap-3 text-sm"
          title={row.detail ? `${row.label}: ${formatValue(row.value)} · ${row.detail}` : undefined}
        >
          <span className="flex min-w-0 items-center gap-2">
            {row.marker}
            <span className="truncate">{row.label}</span>
          </span>
          <span className="flex items-center gap-2">
            <span
              className="h-4 max-w-[calc(100%-4.5rem)] rounded-r-[4px] bg-primary transition-opacity group-hover:opacity-80"
              style={{ width: `${(row.value / max) * 100}%`, minWidth: row.value > 0 ? 2 : 0 }}
              aria-hidden
            />
            <span className="tabular shrink-0 font-semibold">{formatValue(row.value)}</span>
          </span>
        </li>
      ))}
    </ul>
  )
}

/** A compact table used as the accessible alternative to a chart. */
export function DataTable({
  columns,
  rows,
}: {
  columns: { key: string; label: string; numeric?: boolean }[]
  rows: Record<string, ReactNode>[]
}) {
  return (
    <div className="max-h-72 overflow-auto rounded-md border">
      <Table>
        <TableHeader className="sticky top-0 bg-card">
          <TableRow>
            {columns.map((c) => (
              <TableHead key={c.key} className={c.numeric ? 'text-right' : undefined}>
                {c.label}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row, i) => (
            <TableRow key={i}>
              {columns.map((c) => (
                <TableCell key={c.key} className={c.numeric ? 'tabular text-right' : undefined}>
                  {row[c.key]}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
