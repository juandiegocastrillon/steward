"use client";

import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

// The Review screen's charts. Each takes plain, already-computed data.

const CONTROL = "#8f8d86";
const TREATMENT = "#d97757";
const GRID = "#efede6";
const AXIS = { fontSize: 12, fill: "#5e5d59" };
const TICKET_COLORS: Record<string, string> = {
  billing: "#d97757",
  bug: "#1f5b99",
  performance: "#5b47b5",
  how_to: "#b8b5aa",
};

const dayTick = (d: number) => `Day ${d}`;

function Frame({ title, note, children }: { title: string; note?: string; children: React.ReactElement }) {
  return (
    <figure className="m-0 flex min-w-0 flex-col gap-2">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-[13px] font-medium">{title}</span>
        {note && <span className="text-xs text-muted">{note}</span>}
      </figcaption>
      <div className="h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">
          {children}
        </ResponsiveContainer>
      </div>
    </figure>
  );
}

export function RateChart({
  data,
  metric,
  target,
  baseline,
}: {
  data: { day: number; control: number; treatment: number }[];
  metric: string;
  target: number | null; // percent
  baseline: number | null; // percent
}) {
  const marks = [target, baseline].filter((v): v is number => v !== null);
  return (
    <Frame title={`${metric}: each day on its own`} note="Each point is only that day's users">
      <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="day" tickFormatter={dayTick} tick={AXIS} />
        <YAxis
          tick={AXIS}
          tickFormatter={(v) => `${Math.round(v * 10) / 10}%`}
          domain={[
            (min: number) => Math.floor(Math.min(min, ...marks)),
            (max: number) => Math.ceil(Math.max(max, ...marks)),
          ]}
          width={48}
        />
        <Tooltip labelFormatter={(d) => dayTick(Number(d))} formatter={(v) => `${Number(v).toFixed(2)}%`} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        {baseline !== null && (
          <ReferenceLine
            y={baseline}
            stroke="#8f8d86"
            strokeDasharray="2 3"
            label={{ value: `Baseline ${baseline}%`, position: "insideBottomRight", fontSize: 11, fill: "#5e5d59" }}
          />
        )}
        {target !== null && (
          <ReferenceLine
            y={target}
            stroke="#1f5b99"
            strokeDasharray="5 4"
            label={{ value: `Target ${target}%`, position: "insideTopRight", fontSize: 11, fill: "#1f5b99" }}
          />
        )}
        <Line type="monotone" dataKey="control" name="Control" stroke={CONTROL} strokeWidth={2} dot={false} />
        <Line type="monotone" dataKey="treatment" name="Treatment" stroke={TREATMENT} strokeWidth={2} dot={false} />
      </LineChart>
    </Frame>
  );
}

// The aggregate view: each arm's rate over all users so far, with a 95% band on
// treatment and the goal's baseline and target lines.
export function CumulativeRateChart({
  data,
  metric,
  target,
  baseline,
}: {
  data: { day: number; control: number; treatment: number; band: [number, number]; p: number }[];
  metric: string;
  target: number | null; // percent
  baseline: number | null; // percent
}) {
  const marks = [target, baseline].filter((v): v is number => v !== null);
  return (
    <Frame title={`${metric}: running rate, day 0 to each day`} note="Shaded: 95% interval on treatment">
      <ComposedChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="day" tickFormatter={dayTick} tick={AXIS} />
        <YAxis
          tick={AXIS}
          tickFormatter={(v) => `${Math.round(v * 10) / 10}%`}
          domain={[
            (min: number) => Math.floor(Math.min(min, ...marks)),
            (max: number) => Math.ceil(Math.max(max, ...marks)),
          ]}
          width={48}
        />
        <Tooltip
          labelFormatter={(d) => dayTick(Number(d))}
          formatter={(v, name, item) => {
            if (Array.isArray(v)) return `${v[0].toFixed(2)}% to ${v[1].toFixed(2)}%`;
            if (name === "Treatment") return `${Number(v).toFixed(2)}% (vs control p = ${item.payload.p.toFixed(3)})`;
            return `${Number(v).toFixed(2)}%`;
          }}
        />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        {baseline !== null && (
          <ReferenceLine
            y={baseline}
            stroke="#8f8d86"
            strokeDasharray="2 3"
            label={{ value: `Baseline ${baseline}%`, position: "insideBottomRight", fontSize: 11, fill: "#5e5d59" }}
          />
        )}
        {target !== null && (
          <ReferenceLine
            y={target}
            stroke="#1f5b99"
            strokeDasharray="5 4"
            label={{ value: `Target ${target}%`, position: "insideTopRight", fontSize: 11, fill: "#1f5b99" }}
          />
        )}
        <Area type="monotone" dataKey="band" name="Treatment 95% interval" fill={TREATMENT} fillOpacity={0.15} stroke="none" legendType="none" />
        <Line type="monotone" dataKey="control" name="Control" stroke={CONTROL} strokeWidth={2} dot={false} />
        <Line type="monotone" dataKey="treatment" name="Treatment" stroke={TREATMENT} strokeWidth={2} dot={{ r: 2 }} />
      </ComposedChart>
    </Frame>
  );
}

export function LatencyChart({ data }: { data: { day: number; control: number; treatment: number }[] }) {
  return (
    <Frame title="p95 latency by arm (ms)">
      <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="day" tickFormatter={dayTick} tick={AXIS} />
        <YAxis tick={AXIS} domain={[0, "auto"]} width={48} />
        <Tooltip labelFormatter={(d) => dayTick(Number(d))} formatter={(v) => `${Math.round(Number(v))} ms`} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Line type="monotone" dataKey="control" name="Control" stroke={CONTROL} strokeWidth={2} dot={false} />
        <Line type="monotone" dataKey="treatment" name="Treatment" stroke={TREATMENT} strokeWidth={2} dot={false} />
      </LineChart>
    </Frame>
  );
}

export function TicketsChart({
  data,
  categories,
}: {
  data: ({ day: number } & Record<string, number>)[];
  categories: { key: string; label: string }[];
}) {
  return (
    <Frame title="Support tickets per day, by category">
      <BarChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="day" tickFormatter={dayTick} tick={AXIS} />
        <YAxis tick={AXIS} allowDecimals={false} width={48} />
        <Tooltip labelFormatter={(d) => dayTick(Number(d))} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        {categories.map((c) => (
          <Bar key={c.key} dataKey={c.key} name={c.label} stackId="t" fill={TICKET_COLORS[c.key] ?? CONTROL} />
        ))}
      </BarChart>
    </Frame>
  );
}
