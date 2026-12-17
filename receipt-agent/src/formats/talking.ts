import { ReceiptWriter, type ReceiptFormat } from "../receipt.js";
import { formatDate, formatLabel, formatTime, toPrintable } from "../format.js";
import {
  ASSUMPTIONS,
  atScale,
  carDistanceKm,
  countPhrase,
  distancePhrase,
  electricCarKm,
  energyAmount,
  gasAmount,
  glassesOfWater,
  lapsAroundEarth,
  mid,
  olympicPools,
  percentPhrase,
  phoneChargePercent,
  returnFlights,
  spoken,
  timesPhrase,
  waterAmount,
} from "../impacts.js";

/** How long the printer waits after each thing it says, in milliseconds. Tune these. */
const PAUSE = {
  afterHey: 3000,
  afterIntro: 3500,
  afterInvestigation: 3500,
  afterNumbers: 3000,
  afterHowMuch: 3500,
  afterComparison: 3000,
  afterUsers: 3500,
  afterScaleEnergy: 3000,
  afterScaleWater: 3500,
  afterScaleGas: 3500,
  afterNoBlame: 3000,
  afterForgot: 5000,
};

/** Edit this line if the figure changes. Last checked: ChatGPT passed 1 billion weekly users in 2026. */
const USERS_LINE =
  "It got me thinking though. ChatGPT alone now has over a billion people using it every week. That is crazy.";

function clip(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 3).trimEnd()}...` : clean;
}

function joinWithAnd(parts: string[]): string {
  if (parts.length <= 1) return parts.join("");
  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

/** The printer talks: short bits of text with pauses in between, then the actual response. */
export const talking: ReceiptFormat = ({ item, content, options }) => {
  const w = new ReceiptWriter(options);

  const energy = mid(item.energy_kwh_min, item.energy_kwh_max);
  const water = mid(item.wcf_liters_min, item.wcf_liters_max);
  const gas = mid(item.gwp_kgco2eq_min, item.gwp_kgco2eq_max);

  const say = (text: string, pauseMs: number) => {
    w.text(text);
    w.pause(pauseMs);
  };

  // Greeting and introduction
  w.text("Hey!", { bold: true, large: true });
  w.pause(PAUSE.afterHey);

  // Inner double quotes would clash with the quotes we put around the subject.
  const subject = clip(toPrintable(item.subject).replaceAll('"', "'"), 120);
  const task = formatLabel(item.task_id).toLowerCase();
  say(
    `I know I'm supposed to print out the response to your request: ${task}, "${subject}".`,
    PAUSE.afterIntro,
  );
  say(
    "However, before I do that, I did some investigation into your request.",
    PAUSE.afterInvestigation,
  );

  const hasNumbers = energy !== null || water !== null || gas !== null;

  if (hasNumbers) {
    // The amounts
    const amounts: string[] = [];
    if (energy !== null) amounts.push(`${energyAmount(energy)} of energy`);
    if (water !== null) amounts.push(`${waterAmount(water)} of water`);
    if (gas !== null) amounts.push(`${gasAmount(gas)} of greenhouse gases`);

    say(
      `It turns out your request needed about ${joinWithAnd(amounts)}.`,
      PAUSE.afterNumbers,
    );
    say("Yeah, I know. How much is even that?", PAUSE.afterHowMuch);

    // Comparisons for this one request
    const glasses = water === null ? null : glassesOfWater(water);
    const phonePercent = energy === null ? null : phoneChargePercent(energy);
    const isSmall =
      (glasses === null || glasses < 1) &&
      (phonePercent === null || phonePercent < 100);

    const comparisons: string[] = [];
    if (glasses !== null) {
      comparisons.push(
        glasses < 1
          ? "the water was not even a glass"
          : `the water was ${countPhrase(glasses, "glass", "glasses")} of water`,
      );
    }
    if (phonePercent !== null) {
      comparisons.push(
        phonePercent < 100
          ? `the energy would ${isSmall ? "only " : ""}charge your phone by ${percentPhrase(phonePercent)}`
          : `the energy would charge your phone fully ${timesPhrase(phonePercent / 100)}`,
      );
    }

    const opening = isSmall
      ? "Don't feel bad. "
      : "Okay, that one was a bit hungrier than most. ";
    let comparisonText =
      comparisons.length > 0
        ? `${opening}${capitalize(comparisons.join(", and "))}.`
        : "";
    if (gas !== null) {
      const gasLine = `The gases are about what a car makes driving ${distancePhrase(carDistanceKm(gas))}.`;
      comparisonText = comparisonText
        ? `${comparisonText} ${gasLine}`
        : gasLine;
    }
    if (comparisonText) say(comparisonText, PAUSE.afterComparison);

    // Scale
    say(USERS_LINE, PAUSE.afterUsers);

    const people = spoken(ASSUMPTIONS.peopleAtScale);
    say(
      `To put this in perspective: if ${people} people sent exactly the same request as you, here is what it would add up to.`,
      PAUSE.afterIntro,
    );

    if (energy !== null) {
      const km = electricCarKm(atScale(energy));
      const laps = lapsAroundEarth(km);
      const lapsText =
        laps >= 1.5 ? `, around ${spoken(laps)} times around the Earth` : "";
      say(
        `The energy could drive an electric car ${distancePhrase(km)}${lapsText}.`,
        PAUSE.afterScaleEnergy,
      );
    }
    if (water !== null) {
      const pools = olympicPools(atScale(water));
      say(
        `The water would fill ${countPhrase(pools, "Olympic swimming pool", "Olympic swimming pools")}. ` +
          `Just so you know, one pool is about ${spoken(ASSUMPTIONS.olympicPoolLiters)} liters.`,
        PAUSE.afterScaleWater,
      );
    }
    if (gas !== null) {
      const flights = returnFlights(atScale(gas));
      say(
        `And the greenhouse gases would be like a plane flying back and forth between Paris and New York ${timesPhrase(flights)}.`,
        PAUSE.afterScaleGas,
      );
    }

    say(
      "This is not to guilt or blame you. I just found it interesting.",
      PAUSE.afterNoBlame,
    );
  } else {
    say(
      "Hmm, I could not find any numbers for your request, so we will skip the maths.",
      PAUSE.afterNoBlame,
    );
  }

  // The actual response
  say(
    "Oh, I almost forgot what I was supposed to do. Here is your response.",
    PAUSE.afterForgot,
  );

  w.response(content);
  w.rule();
  w.text(
    `ref ${item.id.slice(0, 8)}  ${formatDate(item.created_at, options.timezone)} ${formatTime(item.created_at, options.timezone)}`,
    {
      align: "center",
    },
  );

  return w.lines;
};

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
