import { madridClock, madridDate, madridZone, nearestPoint } from "./intraday";
import { useState } from "react";
import { ny, type Point } from "./market";
export const money = (n: number, currency = "USD") =>
  n.toLocaleString("es-ES", {
    style: "currency",
    currency,
    currencyDisplay: "narrowSymbol",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    useGrouping: "always",
  });
export const pct = (n: number) =>
  (n > 0 ? "+" : "") +
  n.toLocaleString("es-ES", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }) +
  "%";
export const tone = (n: number) => (n < 0 ? "red" : n > 0 ? "green" : "");
export function Mini({ data }: { data: number[] }) {
  if (data.length < 2) return <span>—</span>;
  const low = Math.min(...data),
    h = Math.max(...data) - low || 1;
  return (
    <svg
      className={"mini " + tone(data.at(-1)! - data[0])}
      viewBox="0 0 90 32"
      aria-label="Último mes"
    >
      <polyline
        points={data
          .map((v, i) =>
            [(i * 88) / (data.length - 1) + 1, 29 - (26 * (v - low)) / h].join(
              ",",
            ),
          )
          .join(" ")}
        stroke="currentColor"
        fill="none"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
    </svg>
  );
}
export function Chart({ data, avg }: { data: Point[]; avg?: number }) {
  const [idx, hover] = useState<number>();
  if (!data.length) return null;
  const prices = data.map((v) => v.c);
  const min = Math.min(...prices),
    max = Math.max(...prices),
    span = max - min || max * 0.02;
  const ref =
    avg && avg > min - span * 0.65 && avg < max + span * 0.65 ? avg : undefined;
  const bottom = Math.min(min, ref ?? min) - span * 0.1,
    top = Math.max(max, ref ?? max) + span * 0.1;
  const duration = data.at(-1)!.t - data[0].t;
  const tradingDay = ny(data[0].t);
  const intra = tradingDay === ny(data.at(-1)!.t);
  const axisTime = (t: number) =>
    madridClock(t) + (madridDate(t) !== tradingDay ? " +1" : "");
  const x = (i: number) =>
      intra && duration > 0
        ? (100 * (data[i].t - data[0].t)) / duration
        : (100 * i) / Math.max(1, data.length - 1),
    y = (v: number) => (100 * (top - v)) / (top - bottom);
  const line = prices
    .map((v, i) => (i ? "L" : "M") + x(i) + "," + y(v))
    .join(" ");
  const last = data.length - 1,
    i = Math.min(idx ?? last, last),
    point = data[i];
  const color = prices[last] >= prices[0] ? "#b4f56b" : "#ff748a";
  const explore = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - box.left) / box.width));
    hover(intra ? nearestPoint(data, ratio) : Math.round(ratio * last));
  };
  const label = (t: number) =>
    new Date(t).toLocaleDateString("es-ES", {
      timeZone: madridZone,
      day: "numeric",
      month: "short",
      ...(data[last].t - data[0].t > 31536000000 ? { year: "2-digit" } : {}),
    });
  return (
    <div
      className="plot"
      tabIndex={0}
      role="slider"
      aria-label="Cotización en dólares. Usa las flechas para explorar"
      aria-valuemin={0}
      aria-valuemax={last}
      aria-valuenow={i}
      aria-valuetext={
        label(point.t) +
        (intra ? " " + madridClock(point.t) + " Madrid" : "") +
        " " +
        money(point.c)
      }
      onKeyDown={(e) => {
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
          e.preventDefault();
          hover(
            Math.max(0, Math.min(last, i + (e.key === "ArrowLeft" ? -1 : 1))),
          );
        }
      }}
      onBlur={() => hover(undefined)}
      onPointerLeave={() => hover(undefined)}
      onPointerMove={explore}
      onPointerDown={explore}
    >
      {[0, 1, 2, 3, 4].map((n) => (
        <div key={n} className="gridline" style={{ top: n * 25 + "%" }}>
          <span>{money(top - ((top - bottom) * n) / 4).replace("$", "")}</span>
        </div>
      ))}
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="area">
        <defs>
          <linearGradient id="wash" x1="0" y1="0" x2="0" y2="1">
            <stop stopColor={color} stopOpacity=".33" />
            <stop offset="1" stopColor={color} stopOpacity=".008" />
          </linearGradient>
        </defs>
        <path d={line + " L100,100 L0,100 Z"} fill="url(#wash)" />
        <path
          d={line}
          fill="none"
          stroke={color}
          strokeWidth="2.4"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      {ref && (
        <div className="basis" style={{ top: y(ref) + "%" }}>
          <small>Media {money(ref)}</small>
        </div>
      )}
      {idx !== undefined && (
        <>
          <div className="cursor" style={{ left: x(i) + "%" }} />
          <div
            className="tooltip"
            style={{ left: "clamp(64px," + x(i) + "%,100% - 64px)" }}
          >
            {label(point.t)} {intra && madridClock(point.t) + " Madrid"}
            <b>{money(point.c)}</b>
            {intra && i > 0 && (
              <small className={tone(point.c - data[i - 1].c)}>
                {pct((point.c / data[i - 1].c - 1) * 100)} desde{" "}
                {madridClock(data[i - 1].t)}
              </small>
            )}
          </div>
        </>
      )}
      <div
        className="dot"
        style={{
          left: x(i) + "%",
          top: y(point.c) + "%",
          background: color,
          color,
        }}
      />
      <div className="axis">
        {Array.from(
          { length: Math.min(intra ? 4 : 5, data.length) },
          (_, j) => {
            const t =
              data[
                Math.round(
                  (j * last) / Math.max(1, Math.min(intra ? 3 : 4, last)),
                )
              ].t;
            return (
              <span key={j}>
                {intra
                  ? axisTime(
                      data[0].t +
                        Math.round(
                          ((duration / 60000) * j) /
                            Math.max(1, Math.min(3, last)),
                        ) *
                          60000,
                    )
                  : label(t)}
              </span>
            );
          },
        )}
      </div>
    </div>
  );
}
