# Marketboard

[Ver el panel](https://javierpeigneux.github.io/marketboard/) · React, TypeScript y Vite.

El ejemplo usa datos ficticios. Para comenzar, importa un CSV o añade una posición con el saldo completo y su coste unitario. Abre **Conectar Alpaca** e introduce claves de **Paper Trading**. Las peticiones se limitan a precios e históricos de IEX y SIP diferido. No hay órdenes.

## Datos

- La cartera y la watchlist se almacenan en localStorage del navegador. Las claves Paper se guardan en sessionStorage de la pestaña. No uses claves reales ni un navegador compartido. Otras aplicaciones del mismo origen web pueden compartir el almacenamiento. Bloquea o desconecta la pestaña al terminar.
- **Recordar conexión en este dispositivo** guarda una copia cifrada en localStorage con AES-GCM y una clave derivada mediante PBKDF2-SHA256 (600 000 iteraciones). También puedes guardarla desde **Alpaca · IEX + SIP** en una pestaña conectada. Usa una contraseña local única de al menos 12 caracteres. Al abrir otra sesión, pulsa **Desbloquear Alpaca**. Si olvidas la contraseña, pulsa **Olvidar conexión en este dispositivo** y vuelve a introducir las claves. Olvidar elimina la copia de ese navegador y desconecta la pestaña actual. Otras pestañas abiertas mantienen su sesión.
- La web envía los símbolos a Alpaca. No publica las operaciones ni los importes. No subas extractos al repositorio.
- Las cotizaciones IEX pueden diferir del mercado consolidado. El panel muestra la última operación disponible y compara con el cierre anterior de la fuente. La variación del gráfico compara el primer y último punto del intervalo. El día utiliza la última sesión con barras de cinco minutos de 04:00 a 20:00 de Nueva York. Fuera de la sesión regular se consultan también barras SIP con al menos 15 minutos de retraso. En la tabla se indica la fuente y la hora local del precio. Pulsa Valor para ordenar por importe y vuelve a pulsar para invertir el orden. Las series históricas se ajustan por splits.
- Los totales cubren posiciones en USD y excluyen efectivo, dividendos, comisiones independientes, impuestos y cambio de divisa. Los gráficos muestran la evolución del precio del título.
- **Posiciones** admite un CSV con cabecera `Symbol,Quantity,Average Price,Currency`. Para operaciones usa `Date,Ticker,Type,Quantity,Price per share,Currency` con fechas ISO y BUY/SELL. Incluye todas las compras previas. La media ponderada se mantiene al vender parcialmente. Las posiciones se sustituyen al importar el saldo o el historial completo.
- **Income from Sells** reemplaza los lotes cerrados del historial y añade valores a seguimiento. No acredita saldos abiertos. Las filas de otros ingresos se cuentan y no modifican cantidades. Revisa los símbolos extranjeros y las operaciones corporativas antes de importar.

## Desarrollo

Con Node 24 o superior, ejecuta `npm ci`, `npm run dev`, `npm test` y `npm run build`. Pages publica únicamente `dist` tras superar pruebas y compilación en main.

## Balance

Importa el historial completo de operaciones desde el saldo inicial cero, con Type, Total Amount, Currency y FX Rate. La pestaña Balance reconstruye el efectivo con compras, ventas, dividendos, ingresos y retiradas. El resultado resta las aportaciones netas al valor de las acciones más el efectivo. La rentabilidad simple se calcula sobre dichas aportaciones. Para evitar descuadres, tras una edición manual de posiciones hay que importar de nuevo el extracto completo para actualizar el balance.

Las aportaciones se convierten al cambio histórico del extracto o al del BCE en esa fecha. El patrimonio se convierte al último cambio de referencia disponible. El navegador consulta a Frankfurter solo la serie EUR/USD del BCE desde diez días antes del inicio del informe. Los importes, símbolos y credenciales de Alpaca no se envían a ese servicio.

## Nombres de valores

Al compilar, se prepara un índice de nombres a partir del [directorio de Nasdaq Trader](https://www.nasdaqtrader.com/dynamic/SymDir/nasdaqtraded.txt). La búsqueda funciona en el navegador. Si la descarga falla, se mantienen los nombres locales y los de los extractos. Las importaciones que solo traen símbolos conservan los nombres anteriores.

En Balance, el resultado de inversiones en USD se convierte al cambio de referencia actual. El efecto de la divisa es la diferencia entre las aportaciones netas en dólares convertidas a ese cambio y sus importes históricos en euros. Ambos componentes en euros suman el resultado final antes del redondeo. Cada porcentaje se calcula sobre las aportaciones netas en su propia moneda.

## Trade Republic

Abre [Marketboard para Trade Republic](https://javierpeigneux.github.io/marketboard/?trade-republic) desde el dispositivo donde quieras consultar la cartera. Guarda ese enlace para volver a la misma vista. No requiere Alpaca. Utiliza una entrada de almacenamiento local distinta de la vista general en el mismo origen web. No sincroniza datos entre dispositivos.

Importa el CSV completo de transacciones en EUR. Se procesan las operaciones TRADING de tipo BUY y SELL por ISIN y hora, con cantidades fraccionarias y ventas FIFO. Se usa el importe de ejecución antes de gastos. Las comisiones e impuestos se reparten entre las unidades vendidas y las abiertas. El resultado neto refleja solo los gastos registrados en el archivo. La distribución se calcula a coste de compra. Se excluyen movimientos bancarios y no hay valoración en tiempo real. Cada importación sustituye los datos de Trade Republic de esa vista.
