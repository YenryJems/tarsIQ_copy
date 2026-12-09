import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import EmptyState from './EmptyState';

export function ChartPanel({
  title,
  subtitle,
  badge,
  data = [],
  emptyTitle = 'No data available',
  emptyMessage = 'Data will appear here when activity is recorded.',
  children,
}) {
  return (
    <div className="flex h-[360px] flex-col rounded-[16px] border border-[#e2e8f0] bg-white p-5 shadow-[var(--shadow-soft-card)]">
      <div className="mb-4 flex items-start justify-between gap-4">
        <div>
          <h2 className="text-[18px] leading-[1.45] font-semibold text-[#142543]">{title}</h2>
          {subtitle ? (
            <p className="mt-0.5 text-[14px] leading-[1.45] text-[#64748b]">{subtitle}</p>
          ) : null}
        </div>
        {badge ? (
          <span className="shrink-0 rounded-[8px] border border-[#e2e8f0] bg-[#f8fafc] px-2.5 py-1 text-[12px] font-semibold text-[#64748b]">
            {badge}
          </span>
        ) : null}
      </div>
      {data.length ? (
        <div className="min-h-0 flex-1">
          <ResponsiveContainer width="100%" height="100%">
            {children}
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="min-h-0 flex-1">
          <EmptyState title={emptyTitle} message={emptyMessage} />
        </div>
      )}
    </div>
  );
}

const percentAxis = (value) => `${value}%`;

function AccuracyTooltipContent({ active, payload }) {
  if (!active || !payload || !payload.length) return null;
  const point = payload[0]?.payload;
  if (!point) return null;
  return (
    <div className="rounded-[12px] border border-[#e2e8f0] bg-white px-3.5 py-2.5 text-[12px] shadow-md">
      <p className="font-semibold text-[#142543]">{point.quizTitle || point.assessment}</p>
      {point.dateLabel ? <p className="text-[#64748b]">{point.dateLabel}</p> : null}
      <p className="mt-1 font-bold text-[#0f766e]">
        Accuracy: {point.accuracy}%
        {typeof point.score === 'number' && typeof point.totalQuestions === 'number'
          ? ` (${point.score}/${point.totalQuestions})`
          : ''}
      </p>
    </div>
  );
}

export function AccuracyTrendChart({
  data = [],
  badge = null,
  subtitle = 'Your score accuracy (%) across completed exams by date.',
  emptyTitle = 'No completed exams yet',
  emptyMessage = 'Complete an exam in this room to plot your accuracy over time.',
}) {
  return (
    <ChartPanel
      title="Accuracy over time"
      subtitle={subtitle}
      badge={badge}
      data={data}
      emptyTitle={emptyTitle}
      emptyMessage={emptyMessage}
    >
      <LineChart data={data} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
        <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" vertical={false} />
        <XAxis
          dataKey="assessment"
          tickLine={false}
          axisLine={false}
          tick={{ fill: '#64748b', fontSize: 12 }}
        />
        <YAxis
          domain={[0, 100]}
          ticks={[0, 25, 50, 75, 100]}
          tickFormatter={percentAxis}
          tickLine={false}
          axisLine={false}
          tick={{ fill: '#64748b', fontSize: 12 }}
          width={44}
        />
        <Tooltip content={<AccuracyTooltipContent />} />
        <Line
          type="monotone"
          dataKey="accuracy"
          name="Accuracy"
          stroke="#0d9488"
          strokeWidth={3}
          dot={{ r: 4, fill: '#fff', stroke: '#0d9488', strokeWidth: 2 }}
          activeDot={{ r: 6, fill: '#0d9488', stroke: '#fff', strokeWidth: 2 }}
        />
      </LineChart>
    </ChartPanel>
  );
}

export function CoursePerformanceChart({ data }) {
  return (
    <ChartPanel
      title="Course performance"
      subtitle="Average quiz accuracy by course, compared with the previous period."
      badge="Example data"
      data={data}
    >
      <BarChart
        data={data}
        margin={{ top: 8, right: 12, left: 0, bottom: 4 }}
        barCategoryGap="24%"
        barGap={5}
      >
        <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" vertical={false} />
        <XAxis
          dataKey="course"
          tickLine={false}
          axisLine={false}
          tick={{ fill: '#64748b', fontSize: 12 }}
          interval={0}
        />
        <YAxis
          domain={[0, 100]}
          ticks={[0, 25, 50, 75, 100]}
          tickFormatter={percentAxis}
          tickLine={false}
          axisLine={false}
          tick={{ fill: '#64748b', fontSize: 12 }}
          width={44}
        />
        <Tooltip formatter={(value, name) => [`${value}%`, name]} />
        <Legend verticalAlign="bottom" height={30} />
        <Bar
          dataKey="previous"
          name="Previous period"
          fill="#cbd5e1"
          radius={[6, 6, 0, 0]}
          maxBarSize={42}
        />
        <Bar
          dataKey="current"
          name="Current period"
          fill="#2563eb"
          radius={[6, 6, 0, 0]}
          maxBarSize={42}
        />
      </BarChart>
    </ChartPanel>
  );
}
