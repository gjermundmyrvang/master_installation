import thermal from "node-thermal-printer";
import type { ReceiptLine } from "../receipt.js";
import { sleep } from "../sleep.js";
import type { Printer } from "./types.js";

const { ThermalPrinter, PrinterTypes, CharacterSet } = thermal;

type Options = {
  /** For example "tcp://192.168.1.50:9100" for an Ethernet printer. */
  interface: string;
  width: number;
  /** Name of a code page, for example PC865_NORDIC. */
  characterSet: string;
  pauseScale: number;
  /** Blank lines fed at each pause, so the text slides out past the cutter. */
  pauseFeedLines: number;
};

/** Sends the receipt as ESC/POS to an Epson printer. */
export class ThermalReceiptPrinter implements Printer {
  readonly name: string;
  private readonly printer: InstanceType<typeof ThermalPrinter>;
  private readonly width: number;
  private readonly pauseScale: number;
  private readonly pauseFeedLines: number;

  constructor(options: Options) {
    const characterSet = (CharacterSet as Record<string, unknown>)[options.characterSet];
    if (!characterSet) {
      throw new Error(`Unknown CHARACTER_SET "${options.characterSet}". Try PC865_NORDIC or PC858_EURO.`);
    }

    this.name = `thermal (${options.interface})`;
    this.width = options.width;
    this.pauseScale = options.pauseScale;
    this.pauseFeedLines = options.pauseFeedLines;
    this.printer = new ThermalPrinter({
      type: PrinterTypes.EPSON,
      interface: options.interface,
      width: options.width,
      characterSet: characterSet as never,
      removeSpecialCharacters: false,
      options: { timeout: 5000 },
    });
  }

  async print(lines: ReceiptLine[]): Promise<void> {
    const p = this.printer;

    // Fail early so the caller's retry logic can wait for the printer to come back.
    if (!(await p.isPrinterConnected())) {
      throw new Error(`Printer is not reachable (${this.name}).`);
    }

    p.clear();

    for (const line of lines) {
      switch (line.kind) {
        case "text":
          if (line.align === "center") p.alignCenter();
          else if (line.align === "right") p.alignRight();
          else p.alignLeft();

          if (line.large) p.setTextDoubleHeight();
          if (line.bold) p.bold(true);
          p.println(line.text);
          if (line.bold) p.bold(false);
          if (line.large) p.setTextNormal();
          break;

        case "row":
          p.alignLeft();
          p.leftRight(line.left, line.right);
          break;

        case "rule":
          p.alignLeft();
          p.println((line.heavy ? "=" : "-").repeat(this.width));
          break;

        case "blank":
          p.newLine();
          break;

        case "pause":
          // Send what we have so far, so the printer starts printing now, then wait.
          p.alignLeft();
          for (let i = 0; i < this.pauseFeedLines; i++) p.newLine();
          await p.execute();
          p.clear();
          await sleep(line.ms * this.pauseScale);
          break;
      }
    }

    p.alignLeft();
    p.newLine();
    p.newLine();
    p.cut();

    await p.execute();
  }
}
