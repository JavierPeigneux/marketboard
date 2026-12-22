# Marketboard

[Ver el panel](https://javierpeigneux.github.io/marketboard/) · React, TypeScript y Vite.

El ejemplo usa datos ficticios. Para comenzar, importa un CSV o añade una posición con el saldo completo y su coste unitario. Abre **Conectar Alpaca** e introduce claves de **Paper Trading**. Las peticiones se limitan a precios e históricos de IEX y SIP diferido. No hay órdenes.

## Datos

- La cartera y la watchlist se almacenan en localStorage del navegador. Las claves Paper se guardan en sessionStorage de la pestaña. No uses claves reales ni un navegador compartido. Otras aplicaciones del mismo origen web pueden compartir el almacenamiento. Bloquea o desconecta la pestaña al terminar.
- **Recordar conexión en este dispositivo** guarda una copia cifrada en localStorage con AES-GCM y una clave derivada mediante PBKDF2-SHA256 (600 000 iteraciones). También puedes guardarla desde **Alpaca · IEX + SIP** en una pestaña conectada. Usa una contraseña local única de al menos 12 caracteres. Al abrir otra sesión, pulsa **Desbloquear Alpaca**. Si olvidas la contraseña, pulsa **Olvidar conexión en este dispositivo** y vuelve a introducir las claves. Olvidar elimina la copia de ese navegador y desconecta la pestaña actual. Otras pestañas abiertas mantienen su sesión.
- La web envía los símbolos a Alpaca. No publica las operaciones ni los importes. No subas extractos al repositorio.
- Las cotizaciones IEX pueden diferir del mercado consolidado. El panel muestra la última operación disponible y compara con el cierre anterior de la fuente. La variación del gráfico compara el primer y último punto del intervalo. El día utiliza la última sesión con barras de cinco minutos de 04:00 a 20:00 de Nueva York. Fuera de la sesión regular se consultan también barras SIP con al menos 15 minutos de retraso. En la tabla se indica la fuente y la hora de Madrid del precio. Pulsa Valor para ordenar por importe y vuelve a pulsar para invertir el orden. Las series históricas se ajustan por splits.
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

Abre [Marketboard](https://javierpeigneux.github.io/marketboard/) e importa el CSV de transacciones completo en EUR. Los datos se guardan en cada navegador. La importación sustituye solo los datos de Trade Republic. Se usan compras y ventas FIFO por ISIN, separando las comisiones e impuestos según las unidades vendidas y abiertas. Se excluyen movimientos bancarios. Los totales y el reparto se muestran al coste de adquisición.

Los ETF compatibles de Xetra tienen un gráfico en euros de TradingView en la cartera si siguen abiertos. También se pueden seguir desde Watchlist sin importar una cartera ni conectar Alpaca. El gráfico externo recibe el símbolo público del fondo, puede tener retraso y no se utiliza para calcular el valor de la cartera.

En las acciones de Alpaca, **Rango → Horas** permite explorar una sesión en hora peninsular española, igual que los gráficos. La sesión ampliada suele ir de las 10:00 a las 02:00 del día siguiente (+1). Cuando los cambios de hora de Estados Unidos y Europa no coinciden, va de las 09:00 a las 01:00 del día siguiente. Se incluye el minuto final elegido hasta el cierre de la sesión y se limita el día actual a la hora disponible. Se solicitan barras de un minuto y se muestra el último cierre disponible en cada intervalo de 1, 5, 15 o 60 minutos desde el inicio elegido. El gráfico conserva el primer y último precio disponibles y no inventa precios para minutos sin operaciones. La variación de cada punto se calcula respecto al punto anterior mostrado.

### Valoración de acciones

El PER divide el último precio disponible entre el beneficio diluido por acción de los últimos 12 meses. El PER forward usa la previsión de beneficio por acción del próximo ejercicio fiscal. Ambos utilizan el mismo precio de Alpaca cuando está disponible. Si falta o la vista es de ejemplo, se utiliza el precio de TradingView. Cambiar el periodo del gráfico no modifica la fecha de valoración.

Los beneficios se consultan en el servicio de datos de TradingView para el símbolo seleccionado y se mantienen en memoria durante 15 minutos. La consulta envía el mercado y el símbolo públicos sin claves de Alpaca, cantidades ni costes de compra. Esta interfaz externa puede cambiar o dejar de estar disponible. Se excluyen fondos y datos en divisas incompatibles.
