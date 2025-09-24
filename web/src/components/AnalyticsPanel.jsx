import { useState, useMemo } from "react";
import { gql } from "@apollo/client";
import { useQuery } from "@apollo/client/react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";

const ANALYTICS = gql`
  query Analytics($code: String!, $days: Int!) {
    analytics(code: $code, days: $days) {
      totalClicks
      timeseries { date clicks }
    }
  }
`;


export default function AnalyticsPanel({ code, onClose }) {
  const [days, setDays] = useState(7);

  const { data, loading, error, refetch } = useQuery(ANALYTICS, {
    variables: { code, days },
  });

  const ts = useMemo(() => {
    return (data?.analytics?.timeseries || []).map(d => ({
      ...d,
      // nicer X labels (DD/MM)
      label: (() => {
        try {
          const dt = new Date(d.date);
          const dd = String(dt.getDate()).padStart(2, "0");
          const mm = String(dt.getMonth() + 1).padStart(2, "0");
          return `${dd}/${mm}`;
        } catch { return d.date; }
      })(),
    }));
  }, [data]);

  return (
    <div style={{
      marginTop: 16,
      border: "1px solid #eee",
      borderRadius: 10,
      padding: 12,
      background: "#fafafa",
    }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <h3 style={{ margin: 0 }}>Analytics — {code}</h3>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <select
            value={days}
            onChange={(e) => { setDays(Number(e.target.value)); refetch({ code, days: Number(e.target.value) }); }}
            style={{ padding: 6, borderRadius: 8, border: "1px solid #ddd" }}
          >
            <option value={7}>Last 7 days</option>
            <option value={14}>Last 14 days</option>
            <option value={30}>Last 30 days</option>
          </select>
          <button onClick={onClose} style={{ padding: "6px 10px", borderRadius: 8, border: "1px solid #ddd", background: "white", cursor: "pointer" }}>
            Close
          </button>
        </div>
      </div>

      {loading && <div style={{ marginTop: 10 }}>Loading…</div>}
      {error && <div style={{ marginTop: 10, color: "crimson" }}>Error: {error.message}</div>}

      {data && (
        <>
          <div style={{ marginTop: 8, color: "#444" }}>
            Total clicks: <b>{data.analytics.totalClicks}</b>
          </div>
          <div style={{ width: "100%", height: 280, marginTop: 10 }}>
            <ResponsiveContainer>
              <BarChart data={ts}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="label" />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="clicks" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
    </div>
  );
}
