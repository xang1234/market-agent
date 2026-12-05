import { authenticatedJson, type FetchImpl } from "../http/authFetch.ts";
import { listSavedScreens } from "../screener/savedScreens.ts";

export type UniverseOption = { id: string; label: string };

export type PickerUniverseSource = "watchlist" | "portfolio" | "screen";

export type UniverseOptions = Record<PickerUniverseSource, UniverseOption[]>;

export const EMPTY_UNIVERSE_OPTIONS: UniverseOptions = Object.freeze({
  watchlist: [],
  portfolio: [],
  screen: [],
});

export async function fetchUniverseOptions(args: {
  userId: string;
  fetchImpl?: FetchImpl;
}): Promise<UniverseOptions> {
  const [watchlist, portfolio, screen] = await Promise.all([
    authenticatedJson<{ watchlists: Array<{ watchlist_id: string; name: string }> }>("/v1/watchlists", args)
      .then((body) => body.watchlists.map((w) => ({ id: w.watchlist_id, label: w.name })))
      .catch(emptyWithWarning("watchlists")),
    authenticatedJson<{ portfolios: Array<{ portfolio_id: string; name: string }> }>("/v1/portfolios", args)
      .then((body) => body.portfolios.map((p) => ({ id: p.portfolio_id, label: p.name })))
      .catch(emptyWithWarning("portfolios")),
    listSavedScreens(args)
      .then((screens) => screens.map((s) => ({ id: s.screen_id, label: s.name })))
      .catch(emptyWithWarning("screens")),
  ]);
  return { watchlist, portfolio, screen };
}

function emptyWithWarning(label: string) {
  return (error: unknown): UniverseOption[] => {
    console.warn(`agents: failed to load ${label} for the universe picker`, error);
    return [];
  };
}
