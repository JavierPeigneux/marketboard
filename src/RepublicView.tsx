import { fundFor } from "./etfs";
import { FundChart } from "./EuropeanFunds";
import { money, tone } from "./chart";
import { republicTotals } from "./tradeRepublic";
import type { Book } from "./portfolio";
import { Allocation } from "./PortfolioChart";

export function RepublicView({
  book,
  hide,
  balance,
}: {
  book: Book;
  hide: boolean;
  balance: boolean;
}) {
  const data = republicTotals(book);
  if (!data)
    return (
      <section className="panel pad">
        <h2>Tu cartera de Trade Republic</h2>
        <p>
          Exporta todas tus transacciones desde la primera compra. Pulsa
          «Importar CSV» y elige el archivo en este dispositivo.
        </p>
        <p>
          El archivo se procesa aquí. Solo se guardan las inversiones en este
          navegador. Para actualizar la cartera, vuelve a importar el historial
          completo.
        </p>
      </section>
    );
  const { cost, gross, net, open, buys, sells, fees, taxes, openCharges } =
    data;
  const eur = (n: number) => (hide ? "••••" : money(n, "EUR"));
  return (
    <>
      <section className="panel metrics">
        <div>
          <span>Coste abierto · EUR</span>
          <strong>{eur(cost)}</strong>
          <small>
            {open.length} {open.length === 1 ? "posición" : "posiciones"} · Sin
            gastos
          </small>
        </div>
        <div>
          <span>Ventas · Bruto</span>
          <strong className={tone(gross)}>{eur(gross)}</strong>
          <small>{sells} ventas · FIFO</small>
        </div>
        <div>
          <span>Gastos realizados</span>
          <strong>{eur(fees + taxes - openCharges)}</strong>
          <small>Compras y ventas cerradas</small>
        </div>
        <div>
          <span>Ventas · Neto</span>
          <strong className={tone(net)}>{eur(net)}</strong>
          <small>Tras gastos e impuestos del CSV</small>
        </div>
      </section>
      {balance ? (
        <section className="panel pad republic">
          <h2>
            Trade Republic · {buys} compras y {sells} ventas
          </h2>
          <p>
            Comisiones de inversión {eur(fees)} · Impuestos {eur(taxes)}
          </p>
          <p>
            El coste de las posiciones abiertas con gastos asciende a{" "}
            {eur(cost + openCharges)}. Incluye {eur(openCharges)} de gastos
            pendientes de asignar a ventas.
          </p>
          <p>
            Las ventas consumen primero las compras más antiguas (FIFO). Se
            excluyen el efectivo, los intereses y los pagos con tarjeta. El CSV
            no incluye cotizaciones actuales.
          </p>
        </section>
      ) : (
        <>
          <section className="panel pad republic">
            <h2>Trade Republic · Posiciones abiertas</h2>
            {open.length === 0 && <p>No quedan posiciones abiertas.</p>}
            {open.map((p) => (
              <article key={p.symbol}>
                <div>
                  <b>
                    {fundFor(p.symbol)?.ticker} {p.name}
                  </b>
                  <small>{p.symbol}</small>
                </div>
                <div>
                  {hide
                    ? "•••"
                    : p.qty.toLocaleString("es-ES", {
                        maximumFractionDigits: 10,
                      })}
                  <small>Participaciones</small>
                </div>
                <div>
                  {eur(p.avg)}
                  <small>Precio medio FIFO</small>
                </div>
                <div>
                  {eur(p.avg * p.qty)}
                  <small>Coste sin gastos</small>
                </div>
              </article>
            ))}
            <p>
              Importes en euros al coste de compra. El CSV no incluye precios
              actuales.
            </p>
          </section>
          {open.map((p) => {
            const fund = fundFor(p.symbol);
            return fund ? <FundChart key={p.symbol} fund={fund} /> : null;
          })}
          <Allocation
            positions={open}
            currency="EUR"
            quotes={{}}
            name={(s) => book.names[s]}
            hide={hide}
          />
        </>
      )}
    </>
  );
}
