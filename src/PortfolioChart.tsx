import { useState } from "react";
import { money } from "./chart";
import { allocation } from "./allocation";
import type { Position } from "./portfolio";
import type { Quotes } from "./market";

const colors = [
  "#73adff",
  "#ffb46e",
  "#c19bff",
  "#52dac3",
  "#b4f56b",
  "#ff839c",
  "#67d4ff",
  "#f2d371",
];
const weight = (units: number) =>
  units === 0
    ? "<0,01 %"
    : (units / 100).toLocaleString("es-ES", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }) + " %";

export function Allocation({
  currency = "USD",
  positions,
  quotes,
  name,
  hide,
}: {
  currency?: string;
  positions: Position[];
  quotes: Quotes;
  name: (s: string) => string;
  hide: boolean;
}) {
  const [cost, setCost] = useState(false);
  const [pinned, pin] = useState("");
  const [hovered, hover] = useState("");
  const available = allocation(positions, quotes, "market", currency);
  const byCost = cost || !available;
  const data = byCost
    ? allocation(positions, quotes, "cost", currency)
    : available;
  if (!data) return null;
  const { slices, total } = data;
  const symbols = slices.map((s) => s.symbol).sort();
  const palette = new Map(
    symbols.map((s, i) => [
      s,
      colors[i] ?? "hsl(" + ((i * 137.5) % 360) + " 74% 69%)",
    ]),
  );
  const selected = slices.find((s) => s.symbol === (hovered || pinned));
  const toggle = (s: string) => {
    pin(pinned === s ? "" : s);
    hover("");
  };
  return (
    <section
      className="panel allocation"
      aria-label="Distribución de la cartera"
    >
      <div className="between">
        <div>
          <h2>Distribución de la cartera</h2>
          <p>
            {currency === "EUR"
              ? "Peso sobre el coste de compra"
              : !available
                ? "Faltan cotizaciones. Se muestra el coste de compra."
                : byCost
                  ? "Peso sobre el coste de compra"
                  : "Peso sobre el valor de mercado"}{" "}
            · Solo posiciones en {currency}
          </p>
        </div>
        {currency === "USD" && (
          <div className="periods">
            <button
              disabled={!available}
              aria-pressed={!byCost}
              className={!byCost ? "chosen" : ""}
              onClick={() => setCost(false)}
            >
              Valor actual
            </button>
            <button
              aria-pressed={byCost}
              className={byCost ? "chosen" : ""}
              onClick={() => setCost(true)}
            >
              Coste de compra
            </button>
          </div>
        )}
      </div>
      <div className="allocationBody">
        <div className="donut">
          <svg
            viewBox="0 0 220 220"
            aria-hidden="true"
            onPointerLeave={() => hover("")}
          >
            {slices.map(({ symbol, start, share }) => {
              const gap =
                slices.length === 1 ? 0 : Math.min(0.004, share * 0.12);
              return (
                <circle
                  key={symbol}
                  cx="110"
                  cy="110"
                  r="87"
                  fill="none"
                  stroke={palette.get(symbol)}
                  strokeWidth={selected?.symbol === symbol ? 38 : 31}
                  opacity={!selected || selected.symbol === symbol ? 1 : 0.42}
                  pathLength="100"
                  strokeDasharray={(share - gap) * 100 + " 100"}
                  transform={
                    "rotate(" + ((start + gap / 2) * 360 - 90) + " 110 110)"
                  }
                  onPointerEnter={(e) => {
                    if (e.pointerType === "mouse") hover(symbol);
                  }}
                  onClick={() => toggle(symbol)}
                />
              );
            })}
          </svg>
          <div className="donutCenter">
            <small>
              {selected?.symbol ?? (byCost ? "Coste total" : "Valor actual")}
            </small>
            <strong>
              {selected
                ? weight(selected.units)
                : hide
                  ? "100 %"
                  : money(total, currency)}
            </strong>
            <small>
              {selected
                ? hide
                  ? "••••"
                  : money(selected.value, currency)
                : slices.length +
                  (slices.length === 1 ? " posición" : " posiciones")}
            </small>
          </div>
        </div>
        <div className="allocationLegend" onPointerLeave={() => hover("")}>
          {slices.map(({ symbol, value, units }) => (
            <button
              key={symbol}
              aria-pressed={pinned === symbol}
              className={selected?.symbol === symbol ? "highlight" : ""}
              onPointerEnter={(e) => {
                if (e.pointerType === "mouse") hover(symbol);
              }}
              onFocus={() => hover(symbol)}
              onBlur={() => hover("")}
              onClick={() => toggle(symbol)}
            >
              <i style={{ background: palette.get(symbol) }} />
              <div>
                <b>{symbol}</b>
                <small>{name(symbol)}</small>
              </div>
              <div>
                <b>{weight(units)}</b>
                <small>{hide ? "••••" : money(value, currency)}</small>
              </div>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
