import type { PrintSettings } from "../config.js";
import { ConsolePrinter } from "./console.js";
import { ThermalReceiptPrinter } from "./thermal.js";
import type { Printer } from "./types.js";

export type { Printer } from "./types.js";

export function createPrinter(config: PrintSettings): Printer {
  if (config.printerMode === "thermal") {
    return new ThermalReceiptPrinter({
      interface: config.printerInterface,
      width: config.width,
      characterSet: config.characterSet,
      pauseScale: config.pauseScale,
      pauseFeedLines: config.pauseFeedLines,
    });
  }

  return new ConsolePrinter({
    width: config.width,
    pauseScale: config.pauseScale,
    pauseFeedLines: config.pauseFeedLines,
  });
}
