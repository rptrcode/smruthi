import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  Sun,
  Wind,
} from "lucide-react";
import type { JournalWeather } from "../../types/api";

const conditionIcons = {
  clear: Sun,
  sunny: Sun,
  mostlyclear: Sun,
  partlycloudy: CloudSun,
  mostlycloudy: Cloud,
  cloudy: Cloud,
  overcast: Cloud,
  drizzle: CloudDrizzle,
  rain: CloudRain,
  storm: CloudLightning,
  thunder: CloudLightning,
  snow: CloudSnow,
  fog: CloudFog,
  mist: CloudFog,
  wind: Wind,
} as const;

function readableCondition(condition: string): string {
  return condition
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function iconFor(condition: string | null | undefined) {
  const key = (condition ?? "").replace(/[^a-z]/gi, "").toLowerCase();
  if (key.includes("thunder") || key.includes("storm")) return CloudLightning;
  if (key.includes("drizzle")) return CloudDrizzle;
  if (key.includes("rain")) return CloudRain;
  if (key.includes("snow")) return CloudSnow;
  if (key.includes("fog") || key.includes("mist")) return CloudFog;
  if (key.includes("wind")) return Wind;
  if (key.includes("partly")) return CloudSun;
  if (key.includes("cloud")) return Cloud;
  if (key.includes("clear") || key.includes("sun")) return Sun;
  return conditionIcons[key as keyof typeof conditionIcons] ?? CloudSun;
}

export function JournalWeatherBadge({ weather, label }: { weather: JournalWeather; label: string }) {
  const Icon = iconFor(weather.condition);
  return (
    <div className="mt-3 inline-flex max-w-full items-center gap-2 rounded-2xl border border-[var(--accent-primary)]/20 bg-[var(--accent-soft)] px-3 py-2 text-[var(--accent-primary)]">
      <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
      <span className="min-w-0 truncate text-sm font-semibold">{weather.text}</span>
      {weather.condition && (
        <span className="truncate text-xs opacity-80">{readableCondition(weather.condition)}</span>
      )}
      <span className="sr-only">{label}</span>
    </div>
  );
}
