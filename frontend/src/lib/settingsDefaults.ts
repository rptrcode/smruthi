import { parse } from "yaml";
import defaultsYaml from "../../../config/app-settings.defaults.yaml?raw";
import type { AppSettings } from "../types/api";

const parsedDefaults: unknown = parse(defaultsYaml);

if (!parsedDefaults || typeof parsedDefaults !== "object" || Array.isArray(parsedDefaults)) {
  throw new Error("The app settings defaults YAML must contain a mapping.");
}

export const DEFAULT_APP_SETTINGS = parsedDefaults as AppSettings;
