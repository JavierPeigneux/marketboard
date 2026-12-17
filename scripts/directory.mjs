import { writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { parseDirectory, parseExchanges } from "../src/names.ts";

try {
  const source = execFileSync(
    "curl",
    [
      "-fsSL",
      "--retry",
      "2",
      "--max-time",
      "15",
      "https://www.nasdaqtrader.com/dynamic/SymDir/nasdaqtraded.txt",
    ],
    { encoding: "utf8", maxBuffer: 8000000 },
  );
  const names = parseDirectory(source);
  if (Object.keys(names).length < 3000) throw Error("Directorio incompleto");
  writeFileSync("dist/companies.json", JSON.stringify(names));
  writeFileSync("dist/exchanges.json", JSON.stringify(parseExchanges(source)));
  console.log(
    Object.keys(names).length,
    "símbolos del directorio Nasdaq Trader",
  );
} catch {
  console.warn("Directorio no disponible. Se usarán los nombres locales.");
  writeFileSync("dist/companies.json", "{}");
  writeFileSync("dist/exchanges.json", "{}");
}
