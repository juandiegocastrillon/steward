"use client";

import { CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Scatter, Tooltip, XAxis, YAxis } from "recharts";

// Calibration: stated confidence against the share of calls that were right. A
// well-calibrated forecaster sits on the diagonal.

const CLAUDE = "#d97757";
const TEAM = "#1f5b99";
const AXIS = { fontSize: 12, fill: "#5e5d59" };

export type CalPoint = { x: number; y: number; n: number; label: string };

export function CalibrationChart({ claude, team }: { claude: CalPoint[]; team: CalPoint[] }) {
  return (
    <figure className="m-0 flex min-w-0 flex-col gap-2">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-[13px] font-medium">Calibration: stated confidence vs share right</span>
        <span className="text-xs text-muted">Dashed line: perfect calibration</span>
      </figcaption>
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart margin={{ top: 8, right: 16, bottom: 16, left: 0 }}>
            <CartesianGrid stroke="#efede6" />
            <XAxis
              type="number"
              dataKey="x"
              domain={[40, 100]}
              ticks={[40, 50, 60, 70, 80, 90, 100]}
              tick={AXIS}
              tickFormatter={(v) => `${v}%`}
              label={{ value: "Stated confidence", position: "insideBottom", offset: -8, fontSize: 12, fill: "#5e5d59" }}
            />
            <YAxis type="number" dataKey="y" domain={[0, 100]} tick={AXIS} tickFormatter={(v) => `${v}%`} width={48} />
            <Tooltip
              formatter={(v, name) => [`${Math.round(Number(v))}%`, name]}
              labelFormatter={() => ""}
              content={({ payload }) => {
                const p = payload?.[0]?.payload as CalPoint | undefined;
                if (!p || p.n === undefined) return null;
                return (
                  <div className="rounded-lg border border-line bg-white px-3 py-2 text-xs">
                    {p.label}: {p.n} calls, {Math.round(p.y)}% right at {Math.round(p.x)}% stated
                  </div>
                );
              }}
            />
            <Legend verticalAlign="top" wrapperStyle={{ fontSize: 12 }} />
            <Line
              data={[
                { x: 40, y: 40 },
                { x: 100, y: 100 },
              ]}
              dataKey="y"
              stroke="#8f8d86"
              strokeDasharray="4 4"
              dot={false}
              legendType="none"
              isAnimationActive={false}
              name="Perfect"
            />
            <Scatter data={claude} name="Claude" fill={CLAUDE} line={{ stroke: CLAUDE }} />
            <Scatter data={team} name="Team" fill={TEAM} line={{ stroke: TEAM }} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}
