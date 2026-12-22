import { Valuation } from "./ValuationPanel";
import {
  madridClock,
  madridDate,
  madridSession,
  madridZone,
  type Intraday,
} from "./intraday";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowDownRight,
  ArrowUpRight,
  CalendarRange,
  ChevronRight,
  RefreshCw,
  Plus,
  Upload,
  Star,
  X,
  Search,
  Wallet,
  Activity,
  History,
  Eye,
  EyeOff,
  Pencil,
  Trash2,
  Check,
  ChartNoAxesCombined,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  ArrowRight,
  LockKeyhole,
} from "lucide-react";
import "@fontsource-variable/inter/index.css";
import "./style.css";
import { Chart, Mini, money, pct, tone } from "./chart";
import { localNames, type Names } from "./names";
import { companies, sample } from "./demo";
import {
  empty,
  merge,
  numberOf,
  parseCSV,
  summarizeSales,
  compareValue,
  compareGross,
  valid,
  type Book,
  type Position,
} from "./portfolio";
import { day, ny, session, type Keys, type Period } from "./market";
import { Allocation } from "./PortfolioChart";
import { BalanceView } from "./BalanceView";
import { Realized } from "./realized";
import { useMarket } from "./feed";
import { AlpacaConnection } from "./AlpacaConnection";
import { RepublicView } from "./RepublicView";
import { EuropeanFunds } from "./EuropeanFunds";
import { funds, fundFor } from "./etfs";
const storage = "marketboard.v1";
const initialBook =
  localStorage.getItem(storage) ?? localStorage.getItem("marketboard.tr.v1");
const vaultKey = storage + ".alpaca";

const periods: Period[] = ["1D", "1S", "1M", "1A", "Rango"];
const nav = ["Cartera", "Watchlist", "Historial", "Balance"];
const logoColors = [
  "#87a0ff",
  "#fb9d63",
  "#53d8ca",
  "#d49afc",
  "#97d4ff",
  "#f299ad",
];
function Logo({ s }: { s: string }) {
  const color =
    (
      {
        NVDA: "#a9e85a",
        MSFT: "#79baff",
        AAPL: "#fafafa",
        AMZN: "#ffab42",
        GOOGL: "#88acff",
        META: "#6298ff",
        TSLA: "#ff6378",
      } as Record<string, string>
    )[s] || logoColors[s.charCodeAt(0) % 6];
  return (
    <span className="logo" style={{ color, background: color + "18" }}>
      {s === "MSFT" ? (
        <i className="windows" />
      ) : s === "NVDA" ? (
        <Eye size={23} strokeWidth={2.6} />
      ) : s === "META" ? (
        "∞"
      ) : s === "AMZN" ? (
        "a"
      ) : (
        s[0]
      )}
    </span>
  );
}
function Delta({ n }: { n: number }) {
  return (
    <span className={"delta " + tone(n)}>
      {n < 0 ? <ArrowDownRight /> : <ArrowUpRight />}
      {pct(n)}
    </span>
  );
}
function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
    ref.current
      ?.querySelector<HTMLInputElement>(
        "input:not([type=file]):not([readonly])",
      )
      ?.focus();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="inside">
        <div className="between">
          <h2>{title}</h2>
          <button className="icon" aria-label="Cerrar" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
function App() {
  const [book, save] = useState<Book>(
    () => JSON.parse(initialBook ?? "null") ?? empty(),
  );
  const [keys, connect] = useState<Keys | null>(() =>
    JSON.parse(sessionStorage.getItem(storage) ?? "null"),
  );
  const [demo, preview] = useState(
    !initialBook && !keys && !localStorage.getItem(vaultKey),
  );
  const [tab, navigate] = useState(() =>
    book.positions.length
      ? 0
      : book.sales.length && !keys
        ? 2
        : book.watch.length
          ? 1
          : 0,
  );
  const [modal, open] = useState("");
  const [msg, message] = useState("");
  const [saved, setSaved] = useState(() => localStorage.getItem(vaultKey));
  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key === vaultKey || event.key === null)
        setSaved(localStorage.getItem(vaultKey));
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  const connectionLabel = saved ? "Desbloquear Alpaca" : "Conectar Alpaca";
  const historyKey = storage + ".historyOrder";
  const [grossOrder, setGrossOrder] = useState<
    "ascending" | "descending" | undefined
  >(() => {
    const saved = localStorage.getItem(historyKey);
    return saved === "ascending" || saved === "descending" ? saved : undefined;
  });
  const [grouped, group] = useState(true);
  const [selected, select] = useState("");
  const [period, range] = useState<Period>("1M");
  const today = ny(Date.now());
  const [timed, setTimed] = useState(false);
  const [hours, setHours] = useState<Intraday>(() => {
    const { open, close } = madridSession(today)!;
    return { date: today, from: open, to: close, minutes: 1 };
  });
  const trading = madridSession(hours.date);
  const changeDayOfSession = (date: string) => {
    const next = madridSession(date);
    const regular = hours.from === trading?.open && hours.to === trading?.close;
    setHours(
      regular && next
        ? { ...hours, date, from: next.open, to: next.close }
        : { ...hours, date },
    );
  };
  const intraday = period === "Rango" && timed ? hours : undefined;
  const [from, start] = useState(ny(Date.now() - day * 90)),
    [to, end] = useState(today);
  const [hide, mask] = useState(false);
  const [query, search] = useState("");
  const [sort, order] = useState(
      () => localStorage.getItem(storage + ".order") ?? "",
    ),
    [reverse, flip] = useState(
      () => localStorage.getItem(storage + ".reverse") === "true",
    );
  const [report, review] = useState<ReturnType<typeof parseCSV>>();
  const [editing, edit] = useState<Position>();
  const [draft, setDraft] = useState("");
  const [notice, notify] = useState("");
  const active = demo ? sample : book;
  const { sales } = active;
  const watch = active.watch.filter((s) => !fundFor(s));
  const etfWatch = active.watch.filter((s) => fundFor(s));
  const [chosenETF, chooseETF] = useState("");
  const positions = active.positions.filter((p) => p.source !== "tr");
  const onlyTR =
    !!active.tr && !positions.length && !watch.length && !active.movements;
  const [exchanges, setExchanges] = useState<Names | null>(
    import.meta.env.PROD ? null : {},
  );
  const [directory, setDirectory] = useState<Names>({});
  useEffect(() => {
    if (!import.meta.env.PROD) return;
    fetch("./exchanges.json", { signal: AbortSignal.timeout(5000) })
      .then((r) => r.json())
      .then(setExchanges)
      .catch(() => setExchanges({}));
    fetch("./companies.json")
      .then((res) => res.json())
      .then(setDirectory)
      .catch(() => {});
  }, []);
  const known = localNames(active, companies);
  const name = (s: string) =>
    known[s] || directory[s] || "Nombre no disponible";
  const suggestions =
    modal === "watch"
      ? Object.entries({
          ...companies,
          ...directory,
          ...localNames(book, companies),
          ...Object.fromEntries(
            funds.map((f) => [f.ticker, f.name + " · " + f.isin + " · EUR"]),
          ),
        })
          .filter(([s, n]) =>
            (s + " " + n).toUpperCase().includes(draft.trim()),
          )
          .sort(
            ([a], [b]) =>
              Number(b === draft) - Number(a === draft) ||
              Number(b.startsWith(draft)) - Number(a.startsWith(draft)),
          )
          .slice(0, 6)
      : [];
  const watchSymbol =
    suggestions.find(
      ([s, n]) => s === draft.trim() || n.toUpperCase() === draft.trim(),
    )?.[0] ?? draft.trim();
  const groups = summarizeSales(sales);
  const filterSales = (s: { symbol: string }) =>
    (s.symbol + " " + name(s.symbol))
      .toLowerCase()
      .includes(query.toLowerCase());
  const historyRows = grouped
    ? groups.filter(filterSales)
    : sales.filter(filterSales).sort((a, b) => b.sold.localeCompare(a.sold));
  if (grossOrder) historyRows.sort((a, b) => compareGross(a, b, grossOrder));
  const us = positions.filter((p) => p.currency === "USD");
  const all = [...new Set([...us.map((p) => p.symbol), ...watch])];
  const symbol = all.includes(selected)
    ? selected
    : ((tab === 1 ? watch[0] : us[0]?.symbol) ?? all[0] ?? "");
  const closed = groups.find(
    (g) => g.symbol === symbol && g.currency === "USD",
  );
  const position = us.find((p) => p.symbol === symbol);
  const { quotes, error, loading, update, series } = useMarket(
    all,
    symbol,
    keys,
    demo,
    period,
    from,
    to,
    intraday,
  );
  const quote = quotes[symbol];
  const points = series?.points ?? [];
  const first = points[0]?.c,
    last = points.at(-1)?.c;
  const change = last && first ? (last / first - 1) * 100 : 0;

  const cost = us.reduce((a, p) => a + p.qty * p.avg, 0);
  const complete = us.length > 0 && us.every((p) => quotes[p.symbol]);
  const daily = complete && us.every((p) => quotes[p.symbol].prev);
  const total = complete
    ? us.reduce((a, p) => a + p.qty * quotes[p.symbol].price, 0)
    : 0;
  const yesterday = daily
    ? us.reduce((a, p) => a + p.qty * quotes[p.symbol].prev, 0)
    : 0;
  const amount = (n: number, c = "USD") => (hide ? "••••" : money(n, c));
  const changeDay = (s: string) =>
    quotes[s]?.prev ? (quotes[s].price / quotes[s].prev - 1) * 100 : NaN;
  const close = () => {
    open("");
    message("");
    review(undefined);
    setDraft("");
    edit(undefined);
  };
  function commit(b: Book) {
    localStorage.setItem(storage, JSON.stringify(b));
    save(b);
  }
  function real() {
    preview(false);
    select("");
    search("");
    navigate(book.positions.length ? 0 : 1);
  }
  function view(s: string) {
    select(s);
    requestAnimationFrame(() =>
      document
        .querySelector(".graph")
        ?.scrollIntoView({ block: "start", behavior: "smooth" }),
    );
  }
  function toggle(input: string) {
    const fund = fundFor(input);
    const s = fund?.ticker ?? input;
    if (!valid(s)) return message("Escribe un símbolo de bolsa válido.");
    const remove = book.watch.includes(s);
    if (demo && sample.watch.includes(s)) {
      real();
      return notify("Ejemplo cerrado. Tu lista permanece sin cambios.");
    }
    const b = {
      ...book,
      watch: remove ? book.watch.filter((x) => x !== s) : [s, ...book.watch],
    };
    commit(b);
    if (demo) {
      real();
      navigate(1);
    }
    if (fund) chooseETF(s);
    else if (!remove) select(s);
    close();
    notify(
      remove ? s + " eliminado de tu watchlist" : s + " añadido a tu watchlist",
    );
  }
  useEffect(() => {
    const id = setTimeout(() => notify(""), 3500);
    return () => clearTimeout(id);
  }, [notice]);
  function add(p?: Position, s = "") {
    edit(p);
    setDraft(p?.symbol || s);
    open("position");
  }
  const sorted = (
    tab === 1
      ? watch.map(
          (s) =>
            us.find((p) => p.symbol === s) ?? {
              symbol: s,
              qty: 0,
              avg: 0,
              currency: "USD",
              name: name(s),
            },
        )
      : positions
  ).filter((p) =>
    (p.symbol + " " + name(p.symbol))
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  function value(p: Position) {
    if (sort === "Hoy") return changeDay(p.symbol) || 0;
    if (sort === "Precio") return quotes[p.symbol]?.price ?? 0;
    if (sort === "Resultado")
      return p.qty * ((quotes[p.symbol]?.price ?? p.avg) - p.avg);
    return 0;
  }
  if (sort === "Valor")
    sorted.sort((a, b) => compareValue(a, b, quotes, reverse));
  else if (sort)
    sorted.sort(
      (a, b) =>
        (reverse ? -1 : 1) *
        (sort === "Activo"
          ? a.symbol.localeCompare(b.symbol)
          : value(b) - value(a)),
    );
  const metrics = [
    [
      "Valor de cartera",
      complete ? amount(total) : "—",
      us.length + (us.length === 1 ? " posición USD" : " posiciones USD"),
    ],
    ["Coste de compra", us.length ? amount(cost) : "—", "Capital invertido"],
    [
      "Resultado abierto",
      complete ? amount(total - cost) : "—",
      complete ? <Delta n={(total / cost - 1) * 100} /> : null,
    ],
    [
      "Cambio diario",
      daily ? amount(total - yesterday) : "—",
      daily ? <Delta n={(total / yesterday - 1) * 100} /> : null,
    ],
  ];
  const side = tab === 1 ? us.map((p) => p.symbol) : watch;
  const chooseTab = (i: number) => {
    navigate(i);
    search("");
    if (i !== 2) select(i === 1 ? (watch[0] ?? "") : (us[0]?.symbol ?? ""));
  };
  return (
    <>
      <header>
        <div className="shell bar">
          <button className="brand" onClick={() => chooseTab(0)}>
            <img src="./mark.svg" alt="" />
            Marketboard
          </button>
          <nav>
            {nav.map((v, i) =>
              onlyTR && i === 1 ? null : (
                <button
                  key={i}
                  className={tab === i ? "active" : ""}
                  onClick={() => chooseTab(i)}
                >
                  {
                    [
                      <Wallet />,
                      <Star />,
                      <History />,
                      <ChartNoAxesCombined />,
                    ][i]
                  }
                  {v}
                </button>
              ),
            )}
          </nav>
          <div className="actions">
            <button
              aria-label="Ocultar importes"
              className="icon"
              onClick={() => mask(!hide)}
            >
              {hide ? <EyeOff /> : <Eye />}
            </button>
            {!onlyTR && (
              <button className="connect" onClick={() => open("keys")}>
                <i className={keys ? "online" : ""} />
                {keys ? "Alpaca · IEX + SIP" : connectionLabel}
              </button>
            )}
          </div>
        </div>
      </header>
      <main className="shell">
        {demo && (
          <div className="demo">
            <span>Vista de ejemplo · Precios y posiciones simulados</span>
            <button onClick={real}>
              Usar mis datos <ArrowRight />
            </button>
          </div>
        )}
        <div className="between heading">
          <div>
            <h1>
              {
                [
                  "Mi cartera",
                  "Watchlist",
                  "Historial de ventas",
                  "Balance total",
                ][tab]
              }
            </h1>
            <p>
              {onlyTR
                ? "Trade Republic · EUR · Historial del CSV"
                : tab === 3
                  ? "Desde la primera aportación · USD y EUR"
                  : tab === 2
                    ? "Lotes cerrados · Resultado bruto por moneda"
                    : demo
                      ? "Simulación · USD"
                      : keys
                        ? "USD · IEX en directo · SIP con ≥15 min de retraso · Actualización cada minuto"
                        : saved
                          ? "Datos locales · Desbloquea Alpaca para ver precios"
                          : "Datos locales · Conecta Alpaca para ver precios"}
            </p>
          </div>
          <div className="actions">
            {keys && !demo && (
              <button className="icon" aria-label="Actualizar" onClick={update}>
                <RefreshCw className={loading ? "spin" : ""} />
              </button>
            )}
            <button className="outline" onClick={() => open("import")}>
              <Upload />
              Importar CSV
            </button>
            {!onlyTR && tab !== 3 && (
              <button
                className="primary"
                onClick={() => (tab === 0 ? add() : open("watch"))}
              >
                <Plus />
                {tab === 0 ? "Añadir posición" : "Añadir valor"}
              </button>
            )}
          </div>
        </div>
        {error && !demo && <p className="warn">{error}</p>}
        {active.tr && (tab === 0 || tab === 3) && (
          <RepublicView book={active} hide={hide} balance={tab === 3} />
        )}
        {!onlyTR && tab === 0 && (
          <>
            <section className="metrics panel">
              {metrics.map(([label, val, info], i) => (
                <div key={i}>
                  <span>{label}</span>
                  <strong
                    className={
                      i === 2 && complete
                        ? tone(total - cost)
                        : i === 3 && daily
                          ? tone(total - yesterday)
                          : ""
                    }
                  >
                    {val}
                  </strong>
                  {typeof info === "string" ? <small>{info}</small> : info}
                </div>
              ))}
            </section>
            <Allocation
              positions={us}
              quotes={quotes}
              name={name}
              hide={hide}
            />
            {!us.length && (
              <div className="warn">
                No hay posiciones en USD registradas. Importa compras y ventas o
                añade las acciones que conservas con su precio medio.
              </div>
            )}
            {us.length !== positions.length && (
              <div className="warn">
                Los totales y gráficos solo cubren USD. Las demás posiciones
                conservan su moneda original.
              </div>
            )}
          </>
        )}
        {tab === 1 && (
          <EuropeanFunds
            key={chosenETF}
            watch={etfWatch}
            toggle={toggle}
            chosen={chosenETF}
          />
        )}
        {onlyTR && tab !== 2 ? null : tab === 3 ? (
          <BalanceView
            movements={active.movements}
            connected={!!keys}
            hide={hide}
            market={
              positions.length === 0
                ? 0
                : complete && us.length === positions.length
                  ? total
                  : null
            }
            invested={cost}
            onImport={() => open("import")}
          />
        ) : tab !== 2 ? (
          <>
            <div className="columns">
              <section className="panel graph">
                {symbol ? (
                  <>
                    <div className="between">
                      <div className="asset">
                        <Logo s={symbol} />
                        <div>
                          <h2 title={name(symbol)}>{name(symbol)}</h2>
                          <small>{symbol} · USD</small>
                        </div>
                      </div>
                      <button
                        className={
                          "icon " + (watch.includes(symbol) ? "lime" : "")
                        }
                        aria-label="Alternar watchlist"
                        onClick={() => toggle(symbol)}
                      >
                        <Star
                          fill={
                            watch.includes(symbol) ? "currentColor" : "none"
                          }
                        />
                      </button>
                    </div>
                    <div className="between tools">
                      <div className="price">
                        {intraday
                          ? points.length
                            ? money(points[points.length - 1].c)
                            : "—"
                          : quote
                            ? money(quote.price)
                            : "—"}
                        {points.length > 1 && <Delta n={change} />}
                      </div>
                      <div className="periods">
                        {periods.map((p) => (
                          <button
                            key={p}
                            className={p === period ? "chosen" : ""}
                            onClick={() => range(p)}
                          >
                            {p === "Rango" && <CalendarRange />}
                            {p}
                          </button>
                        ))}
                      </div>
                    </div>
                    {exchanges && (
                      <Valuation
                        key={symbol}
                        symbol={symbol}
                        exchange={exchanges[symbol]}
                        price={demo ? undefined : quote?.price}
                        source={quote?.source}
                      />
                    )}
                    {period === "Rango" && (
                      <div className="rangeBox">
                        <div className="rangeTop">
                          <div className="periods">
                            <button
                              className={!timed ? "chosen" : ""}
                              aria-pressed={!timed}
                              onClick={() => setTimed(false)}
                            >
                              Fechas
                            </button>
                            <button
                              className={timed ? "chosen" : ""}
                              aria-pressed={timed}
                              onClick={() => {
                                if (!timed && from === to && from)
                                  changeDayOfSession(from);
                                setTimed(true);
                              }}
                            >
                              Horas
                            </button>
                          </div>
                          {timed && trading && (
                            <small>
                              Madrid · {trading.first}–{trading.last} (+1 día)
                            </small>
                          )}
                        </div>
                        {timed ? (
                          <div className="dates hourly">
                            <label>
                              Día
                              <input
                                type="date"
                                min="2016-01-01"
                                max={today}
                                value={hours.date}
                                onChange={(e) =>
                                  changeDayOfSession(e.target.value)
                                }
                              />
                            </label>
                            <label>
                              Desde
                              {hours.from &&
                              trading &&
                              hours.from <= trading.last
                                ? " (+1)"
                                : ""}
                              <input
                                type="time"
                                min={trading?.first}
                                max={trading?.last}
                                value={hours.from}
                                onChange={(e) =>
                                  setHours({ ...hours, from: e.target.value })
                                }
                              />
                            </label>
                            <label>
                              Hasta
                              {hours.to && trading && hours.to <= trading.last
                                ? " (+1)"
                                : ""}
                              <input
                                type="time"
                                min={trading?.first}
                                max={trading?.last}
                                value={hours.to}
                                onChange={(e) =>
                                  setHours({ ...hours, to: e.target.value })
                                }
                              />
                            </label>
                            <label>
                              Intervalo
                              <select
                                value={hours.minutes}
                                onChange={(e) =>
                                  setHours({
                                    ...hours,
                                    minutes: Number(
                                      e.target.value,
                                    ) as Intraday["minutes"],
                                  })
                                }
                              >
                                {[1, 5, 15, 60].map((m) => (
                                  <option key={m} value={m}>
                                    {m === 60 ? "1 hora" : m + " min"}
                                  </option>
                                ))}
                              </select>
                            </label>
                          </div>
                        ) : (
                          <>
                            <div className="dates">
                              <input
                                aria-label="Desde"
                                type="date"
                                min="2016-01-01"
                                max={to}
                                value={from}
                                onChange={(e) => start(e.target.value)}
                              />
                              <input
                                aria-label="Hasta"
                                type="date"
                                min={from}
                                max={today}
                                value={to}
                                onChange={(e) => end(e.target.value)}
                              />
                            </div>
                          </>
                        )}
                      </div>
                    )}
                    {points.length ? (
                      <Chart
                        key={symbol + period + JSON.stringify(intraday)}
                        data={points}
                        avg={hide ? undefined : position?.avg}
                      />
                    ) : (
                      <div className="empty">
                        <ChartNoAxesCombined />
                        {!keys && !demo ? (
                          <>
                            {closed && (
                              <p>
                                Lotes vendidos · Compra media{" "}
                                {amount(closed.avg)} · Venta media{" "}
                                {amount(closed.proceeds / closed.qty)}
                              </p>
                            )}
                            <button
                              className="outline"
                              onClick={() => open("keys")}
                            >
                              {connectionLabel}
                            </button>
                          </>
                        ) : series ? (
                          series.error ||
                          (intraday
                            ? "Sin operaciones en este intervalo. Prueba otro horario o día de mercado."
                            : "Sin datos IEX en este intervalo")
                        ) : (
                          "Cargando gráfico…"
                        )}
                      </div>
                    )}
                    {!demo && quote?.post && (
                      <p className="after">
                        Último posmercado · {money(quote.post.c)} ·{" "}
                        {new Date(quote.post.t).toLocaleString("es-ES", {
                          timeZone: madridZone,
                          dateStyle: "short",
                          timeStyle: "short",
                        })}{" "}
                        Madrid
                      </p>
                    )}
                    <div className="foot">
                      <span>
                        {position
                          ? "Compra media " + amount(position.avg)
                          : "Sin posición registrada"}
                        {intraday && points.length > 0
                          ? " · " +
                            madridClock(points[0].t) +
                            "–" +
                            madridClock(points.at(-1)!.t) +
                            (madridDate(points.at(-1)!.t) !== hours.date
                              ? " (+1)"
                              : "") +
                            " Madrid"
                          : points.length > 1 && " · Variación " + period}
                      </span>
                      <span>
                        {demo
                          ? "Simulación"
                          : quote
                            ? (intraday
                                ? "Último precio " + money(quote.price) + " · "
                                : "") +
                              session(quote.time) +
                              " · " +
                              quote.source +
                              " · " +
                              new Date(quote.time).toLocaleString("es-ES", {
                                timeZone: madridZone,
                                dateStyle: "short",
                                timeStyle: "short",
                              })
                            : "Sin precio"}
                        {period === "1D" && points.length > 0
                          ? " · " + madridDate(points[0].t) + " · Madrid"
                          : ""}
                      </span>
                    </div>
                  </>
                ) : (
                  <div className="empty">
                    <Activity />
                    Selecciona un valor para ver su gráfico
                    <button className="outline" onClick={() => open("watch")}>
                      Añadir a watchlist
                    </button>
                  </div>
                )}
              </section>
              <section className="panel side">
                <div className="between">
                  <h2>{tab === 1 ? "Mis posiciones" : "Watchlist"}</h2>
                  <button
                    className="icon"
                    aria-label="Añadir"
                    onClick={() => (tab === 1 ? add() : open("watch"))}
                  >
                    <Plus />
                  </button>
                </div>
                {side.slice(0, 5).map((s) => (
                  <button
                    key={s}
                    className={"sideRow " + (symbol === s ? "focus" : "")}
                    onClick={() => view(s)}
                  >
                    <Logo s={s} />
                    <div>
                      <b>{s}</b>
                      <small title={name(s)}>{name(s)}</small>
                    </div>
                    <Mini data={quotes[s]?.mini ?? []} />
                    <div>
                      <b>{quotes[s] ? money(quotes[s].price) : "—"}</b>
                      <small className={tone(changeDay(s))}>
                        {isFinite(changeDay(s)) ? pct(changeDay(s)) : "—"}
                      </small>
                    </div>
                  </button>
                ))}
                {!side.length && (
                  <div className="empty">
                    {tab === 1
                      ? "Aún no hay posiciones abiertas"
                      : "Añade valores para seguirlos"}
                    {tab === 1 && (
                      <button
                        className="outline"
                        onClick={() => add(undefined, symbol)}
                      >
                        Añadir posición {symbol}
                      </button>
                    )}
                  </div>
                )}
                <button
                  className="more"
                  onClick={() => chooseTab(tab === 1 ? 0 : 1)}
                >
                  {tab === 1 ? "Ver cartera" : "Ver watchlist"} <ChevronRight />
                </button>
              </section>
            </div>
            <section className="panel table">
              <div className="between">
                <h2>
                  {tab === 1 ? "En seguimiento" : "Posiciones"}{" "}
                  <small>{sorted.length}</small>
                </h2>
                <label className="search">
                  <Search />
                  <input
                    placeholder="Buscar valor"
                    value={query}
                    onChange={(e) => search(e.target.value)}
                  />
                </label>
              </div>
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      {[
                        "Activo",
                        "Precio",
                        "Hoy",
                        "1 mes",
                        "Cantidad",
                        "Compra media",
                        "Valor",
                        "Resultado",
                        "",
                      ].map((h) => (
                        <th
                          key={h}
                          aria-sort={
                            sort === h && h
                              ? (h === "Activo") !== reverse
                                ? "ascending"
                                : "descending"
                              : undefined
                          }
                        >
                          {[
                            "Activo",
                            "Precio",
                            "Hoy",
                            "Valor",
                            "Resultado",
                          ].includes(h) ? (
                            <button
                              onClick={() => {
                                order(h);
                                const asc = sort === h ? !reverse : false;
                                flip(asc);
                                localStorage.setItem(storage + ".order", h);
                                localStorage.setItem(
                                  storage + ".reverse",
                                  String(asc),
                                );
                              }}
                            >
                              {h}
                              {sort !== h ? (
                                <ArrowUpDown />
                              ) : (h === "Activo") !== reverse ? (
                                <ArrowUp />
                              ) : (
                                <ArrowDown />
                              )}
                            </button>
                          ) : (
                            h
                          )}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {sorted.map((p) => {
                      const s = p.symbol,
                        q = p.currency === "USD" ? quotes[s] : undefined,
                        gain = q ? (q.price - p.avg) * p.qty : 0;
                      return (
                        <tr
                          key={s}
                          className={symbol === s ? "focus" : ""}
                          onClick={() => p.currency === "USD" && view(s)}
                        >
                          <td>
                            <button className="asset">
                              <Logo s={s} />
                              <div>
                                <b>{s}</b>
                                <small title={name(s)}>{name(s)}</small>
                              </div>
                            </button>
                          </td>
                          <td>
                            {q ? (
                              <>
                                {money(q.price)}
                                {!demo && (
                                  <small>
                                    {session(q.time)} · {q.source} ·{" "}
                                    {new Date(q.time).toLocaleString("es-ES", {
                                      timeZone: madridZone,
                                      day: "2-digit",
                                      month: "2-digit",
                                      hour: "2-digit",
                                      minute: "2-digit",
                                    })}
                                  </small>
                                )}
                              </>
                            ) : (
                              "—"
                            )}
                          </td>
                          <td>{q?.prev ? <Delta n={changeDay(s)} /> : "—"}</td>
                          <td>
                            <Mini data={q?.mini ?? []} />
                          </td>
                          <td>
                            {p.qty ? (hide ? "•••" : +p.qty.toFixed(8)) : "—"}
                          </td>
                          <td>{p.qty ? amount(p.avg, p.currency) : "—"}</td>
                          <td>{p.qty && q ? amount(q.price * p.qty) : "—"}</td>
                          <td className={tone(gain)}>
                            {p.qty && q ? (
                              <>
                                {amount(gain)}
                                <small>
                                  {pct((q.price / p.avg - 1) * 100)}
                                </small>
                              </>
                            ) : (
                              "—"
                            )}
                          </td>
                          <td onClick={(e) => e.stopPropagation()}>
                            <div className="actions">
                              {tab === 1 ? (
                                <>
                                  <button
                                    aria-label={"Posición " + s}
                                    className="icon"
                                    onClick={() =>
                                      add(!demo && p.qty ? p : undefined, s)
                                    }
                                  >
                                    <Plus />
                                  </button>
                                  <button
                                    aria-label={"Quitar " + s}
                                    className="icon"
                                    onClick={() => toggle(s)}
                                  >
                                    <Star fill="currentColor" />
                                  </button>
                                </>
                              ) : (
                                <button
                                  aria-label={"Editar " + s}
                                  className="icon"
                                  onClick={() => add(demo ? undefined : p, s)}
                                >
                                  <Pencil />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {!sorted.length && (
                <p className="pad">No hay valores que mostrar.</p>
              )}
            </section>
          </>
        ) : (
          <>
            {sales.length > 0 && (
              <Realized
                sales={sales}
                name={name}
                hide={hide}
                onSelect={(s) => {
                  search(s);
                  group(false);
                  document
                    .querySelector(".history")
                    ?.scrollIntoView({ behavior: "smooth" });
                }}
              />
            )}
            <section className="panel history">
              {!sales.length ? (
                <p>
                  Importa tu informe de ventas para consultar los lotes
                  cerrados.
                </p>
              ) : (
                <>
                  <div className="actions">
                    <b>{sales.length} lotes</b>
                    {[...new Set(sales.map((s) => s.currency))].map((c) => {
                      const sum = sales
                        .filter((s) => s.currency === c)
                        .reduce((a, s) => a + s.pnl, 0);
                      return (
                        <b key={c} className={tone(sum)}>
                          {amount(sum, c)} {c}
                        </b>
                      );
                    })}
                  </div>
                  <p>
                    Las cantidades corresponden a títulos vendidos. El informe
                    no acredita el saldo que conservas.
                  </p>
                  <div className="between historytools">
                    <div className="periods">
                      <button
                        className={grouped ? "chosen" : ""}
                        onClick={() => group(true)}
                      >
                        Por valor ({groups.length})
                      </button>
                      <button
                        className={!grouped ? "chosen" : ""}
                        onClick={() => group(false)}
                      >
                        Por lote
                      </button>
                    </div>
                    <label className="search">
                      <Search />
                      <input
                        placeholder="Buscar valor"
                        value={query}
                        onChange={(e) => search(e.target.value)}
                      />
                    </label>
                  </div>
                  {grossOrder && (
                    <div className="between grossnote">
                      <small>
                        Importes en su moneda original, sin conversión.
                      </small>
                      <button
                        onClick={() => {
                          setGrossOrder(undefined);
                          localStorage.removeItem(historyKey);
                        }}
                      >
                        Restablecer orden
                      </button>
                    </div>
                  )}
                  <div className="scroll">
                    <table>
                      <thead>
                        <tr>
                          {(grouped
                            ? [
                                "Valor",
                                "Lotes",
                                "Vendidas",
                                "Compra media",
                                "Venta media",
                                "Precio",
                                "Resultado bruto",
                              ]
                            : [
                                "Valor",
                                "Compra",
                                "Venta",
                                "Cantidad",
                                "Coste unitario",
                                "Venta unitaria",
                                "Resultado bruto",
                              ]
                          ).map((h) => (
                            <th
                              key={h}
                              aria-sort={
                                h === "Resultado bruto" ? grossOrder : undefined
                              }
                            >
                              {h === "Resultado bruto" ? (
                                <button
                                  onClick={() => {
                                    const next =
                                      grossOrder === "descending"
                                        ? "ascending"
                                        : "descending";
                                    setGrossOrder(next);
                                    localStorage.setItem(historyKey, next);
                                  }}
                                >
                                  {h}
                                  {!grossOrder ? (
                                    <ArrowUpDown />
                                  ) : grossOrder === "ascending" ? (
                                    <ArrowUp />
                                  ) : (
                                    <ArrowDown />
                                  )}
                                </button>
                              ) : (
                                h
                              )}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {historyRows.map((s, i) => (
                          <tr key={i}>
                            <td>
                              <button
                                className="asset"
                                onClick={() => {
                                  search(s.symbol);
                                  group(false);
                                }}
                              >
                                <Logo s={s.symbol} />
                                <div>
                                  <b>{s.symbol}</b>
                                  <small title={name(s.symbol)}>
                                    {name(s.symbol)}
                                  </small>
                                </div>
                              </button>
                            </td>
                            {"count" in s ? (
                              <td>{s.count}</td>
                            ) : (
                              <>
                                <td>{s.acquired}</td>
                                <td>{s.sold}</td>
                              </>
                            )}
                            <td>{hide ? "•••" : +s.qty.toFixed(8)}</td>
                            <td>{amount(s.avg, s.currency)}</td>
                            <td>{amount(s.proceeds / s.qty, s.currency)}</td>
                            {"count" in s && (
                              <td>
                                {s.currency === "USD" && quotes[s.symbol] ? (
                                  <button
                                    onClick={() => {
                                      chooseTab(1);
                                      view(s.symbol);
                                    }}
                                  >
                                    {money(quotes[s.symbol].price)}{" "}
                                    <ChevronRight />
                                  </button>
                                ) : (
                                  "—"
                                )}
                              </td>
                            )}
                            <td className={tone(s.pnl)}>
                              {amount(s.pnl, s.currency)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </section>
          </>
        )}
        <footer>
          <span>
            <LockKeyhole /> Cartera guardada en este navegador
          </span>
          <button
            onClick={() => {
              preview(!demo);
              select("");
              navigate(0);
            }}
          >
            {demo ? "Salir del ejemplo" : "Ver ejemplo"}
          </button>
        </footer>
      </main>
      {notice && (
        <div role="status" className="toast">
          {notice}
        </div>
      )}
      {modal === "keys" && (
        <Modal title="Alpaca · Paper Trading" close={close}>
          <AlpacaConnection
            key={saved ?? "new"}
            keys={keys}
            saved={saved}
            finish={(next, record, notice) => {
              try {
                if (record !== saved) {
                  if (record) localStorage.setItem(vaultKey, record);
                  else localStorage.removeItem(vaultKey);
                  setSaved(record);
                }
                if (next) sessionStorage.setItem(storage, JSON.stringify(next));
                else sessionStorage.removeItem(storage);
              } catch {
                message(
                  "No se pudo actualizar el almacenamiento del navegador.",
                );
                return;
              }
              connect(next);
              if (next && !keys) real();
              close();
              notify(notice);
            }}
          />
          {msg && <p className="red">{msg}</p>}
        </Modal>
      )}
      {modal === "watch" && (
        <Modal title="Añadir a watchlist" close={close}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              toggle(watchSymbol);
            }}
          >
            <label>
              Símbolo, empresa o ETF europeo
              <input
                autoFocus
                placeholder="Ej. AMD o VUAA"
                value={draft}
                onChange={(e) =>
                  setDraft(e.target.value.toUpperCase().trimStart())
                }
              />
            </label>
            <div className="suggest">
              {suggestions.map(([s, n]) => (
                <button type="button" key={s} onClick={() => setDraft(s)}>
                  <Logo s={s} />
                  <b>{s}</b>
                  <small>{n}</small>
                  {book.watch.includes(s) && <Check />}
                </button>
              ))}
            </div>
            <button
              className="primary"
              disabled={
                !valid(watchSymbol) ||
                book.watch.includes(fundFor(watchSymbol)?.ticker ?? watchSymbol)
              }
            >
              {book.watch.includes(fundFor(watchSymbol)?.ticker ?? watchSymbol)
                ? "Ya en seguimiento"
                : "Añadir " + watchSymbol}
            </button>
          </form>
          {msg && <p className="red">{msg}</p>}
        </Modal>
      )}
      {modal === "position" && (
        <Modal
          title={editing ? "Editar posición" : "Añadir posición"}
          close={close}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              try {
                if (!valid(draft)) throw Error("Símbolo no válido");
                if (fundFor(draft))
                  throw Error(
                    "Añade el ETF en Watchlist o importa tu CSV en euros.",
                  );
                if (
                  book.positions.some(
                    (p) => p.source === "tr" && p.symbol === draft,
                  )
                )
                  throw Error(
                    "Actualiza esta posición desde el CSV de Trade Republic.",
                  );
                const qty = numberOf(String(f.get("qty"))),
                  avg = numberOf(String(f.get("avg")));
                if (qty <= 0 || avg <= 0) throw Error("Usa valores positivos.");
                const p = {
                  qty,
                  avg,
                  name:
                    localNames(book, companies)[draft] ||
                    directory[draft] ||
                    draft,
                  currency: editing?.currency ?? "USD",
                  symbol: draft,
                };
                commit({
                  ...book,
                  movements: undefined,
                  positions: [
                    p,
                    ...book.positions.filter((x) => x.symbol !== draft),
                  ],
                });
                real();
                navigate(0);
                select(draft);
                close();
              } catch (err) {
                message((err as Error).message);
              }
            }}
          >
            <label>
              Símbolo
              <input
                required
                readOnly={!!editing}
                placeholder="Ej. AAPL"
                value={draft}
                onChange={(e) => setDraft(e.target.value.toUpperCase().trim())}
              />
            </label>
            <label>
              Acciones actuales
              <input
                name="qty"
                required
                inputMode="decimal"
                defaultValue={editing?.qty}
              />
            </label>
            <label>
              Precio medio de compra ({editing?.currency ?? "USD"})
              <input
                name="avg"
                required
                inputMode="decimal"
                defaultValue={editing?.avg}
              />
            </label>
            <p>
              Introduce el saldo completo de la posición. Sustituye la cantidad
              y el coste anteriores de ese símbolo.
            </p>
            <button className="primary">Guardar posición</button>
          </form>
          {editing && (
            <button
              className="red remove"
              onClick={() => {
                if (
                  confirm(
                    "¿Eliminar la posición " + draft + " de este navegador?",
                  )
                ) {
                  commit({
                    ...book,
                    movements: undefined,
                    positions: book.positions.filter((x) => x.symbol !== draft),
                  });
                  close();
                }
              }}
            >
              <Trash2 /> Eliminar posición
            </button>
          )}
          {msg && <p className="red">{msg}</p>}
        </Modal>
      )}
      {modal === "import" && (
        <Modal title="Importar CSV" close={close}>
          <p>
            Se lee en tu navegador. Admite Trade Republic (transacciones en
            EUR), informes de ventas, compras y ventas o posiciones con Symbol,
            Quantity, Average Price y Currency.
          </p>
          <label className="file">
            <Upload />
            Elegir CSV
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                review(undefined);
                message("");
                if (!file) return;
                try {
                  const parsed = parseCSV(await file.text());
                  review(parsed);
                } catch (err) {
                  message((err as Error).message);
                }
              }}
            />
          </label>
          {msg && <p className="red">{msg}</p>}
          {report && (
            <>
              {report.book.tr ? (
                <>
                  <p>
                    Trade Republic · {report.book.tr.buys} compras ·{" "}
                    {report.book.tr.sells} ventas ·{" "}
                    {report.book.positions.length} posiciones abiertas
                  </p>
                  <p>
                    {report.ignored} movimientos excluidos. Solo se importan
                    compras y ventas en EUR. Las ventas se calculan por FIFO.
                  </p>
                  <div className="warn">
                    Se actualizará solo Trade Republic. Usa el historial
                    completo desde la primera compra para evitar perder
                    operaciones anteriores.
                  </div>
                </>
              ) : (
                <>
                  <p>
                    {report.book.sales.length} lotes vendidos · {report.income}{" "}
                    dividendos u otros ingresos · {report.operations} filas de
                    cartera · {report.ignored} omitidas{" "}
                    {report.book.movements &&
                      " · " +
                        report.book.movements.length +
                        " movimientos para Balance"}
                  </p>
                  <div className="warn">
                    {report.operations
                      ? "Se reemplazarán las posiciones ajenas a Trade Republic por " +
                        report.book.positions.length +
                        " posiciones del archivo. Comprueba que incluye todas las compras."
                      : "Este informe solo identifica títulos vendidos o ingresos. Se conservan tus posiciones abiertas."}
                  </div>
                  <p>
                    {report.book.sales.length
                      ? "Se sustituirá el historial de ventas ajeno a Trade Republic. "
                      : ""}
                    Se añadirán hasta {report.book.watch.length} símbolos de
                    seguimiento. Las cotizaciones solo cubren valores
                    estadounidenses.
                  </p>
                </>
              )}
              <button
                className="primary"
                onClick={() => {
                  commit(merge(book, report));
                  real();
                  navigate(
                    report.book.movements && tab === 3
                      ? 3
                      : report.operations
                        ? 0
                        : report.book.sales.length
                          ? 2
                          : 1,
                  );
                  close();
                  notify("CSV importado en este navegador");
                }}
              >
                Importar en este navegador
              </button>
            </>
          )}
        </Modal>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
