// Prints a sample receipt to the terminal. No Supabase connection needed.
// Usage: pnpm demo [format]      Speed up the pauses with PAUSE_SCALE=0.2 pnpm demo talking
import { loadPrintSettings } from "./config.js";
import { buildReceipt, formatNames, getFormat } from "./formats/index.js";
import { ConsolePrinter } from "./printers/console.js";
import type { GeneratedItem } from "./types.js";

const settings = loadPrintSettings();
const formatName = process.argv[2] ?? "standard";
getFormat(formatName);

const item: GeneratedItem = {
  id: "9f3c2a71-5b0e-4c1d-8e55-0a6d1f2b7c90",
  task_id: "text-summary",
  subject: "Hvorfor er himmelen blå? \u201CKort svar\u201D takk 🌤️",
  content_type: "text/markdown",
  storage_path: "demo.md",
  created_at: new Date().toISOString(),
  model: "claude-sonnet",
  impact_estimation_method: "Estimated with the EcoLogits methodology",
  energy_kwh_min: 0.0021,
  energy_kwh_max: 0.0048,
  gwp_kgco2eq_min: 0.000152,
  gwp_kgco2eq_max: 0.0002359,
  wcf_liters_min: 0.0072,
  wcf_liters_max: 0.0153,
};

const content = `# Why the sky is blue

Sunlight looks white, but it is made of many colours. When it hits the atmosphere, **shorter wavelengths** scatter far more than longer ones \u2014 this is called *Rayleigh scattering*.

## Key points

- Blue light scatters about 10 times more than red
- At sunset the light travels through more air 🌅
- Violet scatters even more, but our eyes see it less

1. Light enters the atmosphere
2. Blue is scattered in every direction
3. We see blue from all over the sky

> Fun fact: Mars has a butterscotch sky.

| Colour | Wavelength |
| ------ | ---------- |
| Blue   | 450 nm     |
| Red    | 700 nm     |

Takk for spørsmålet, æøå ÆØÅ!`;

console.log(`Format: ${formatName}. Available: ${formatNames.join(", ")}.`);

const receipt = buildReceipt(formatName, item, content, settings);
await new ConsolePrinter(settings).print(receipt);
