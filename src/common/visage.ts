import type { VisageApi } from "@/common/types/visage";

type Token = foundry.canvas.placeables.Token;

export const VISAGE_MODULE_ID = "visage";

const REQUIRED_METHODS = [
	"apply",
	"remove",
	"revert",
	"isActive",
	"getAvailable",
] as const;

// Returns nothing if a future Visage version drops any of these methods, so
// callers never call into an API that has changed shape.
export function getVisageApi(): VisageApi | undefined {
	const module = game.modules?.get(VISAGE_MODULE_ID);

	if (!module?.active) {
		return undefined;
	}

	const api = module.api;

	if (
		!api ||
		REQUIRED_METHODS.some((method) => typeof api[method] !== "function")
	) {
		return undefined;
	}

	return api as VisageApi;
}

export function isVisageActive(): boolean {
	return game.modules?.get(VISAGE_MODULE_ID)?.active ?? false;
}

// The stack includes visages the user can't see.
export function hasActiveStack(token: Token): boolean {
	const stack = foundry.utils.getProperty(
		token.document,
		`flags.${VISAGE_MODULE_ID}.activeStack`,
	);

	return Array.isArray(stack) && stack.length > 0;
}

// Visage's revert API skips its visibility checks, so only GMs use it.
// Players remove the active layers they can see instead, which keeps hidden
// visages the GM applied in place.
export async function revertVisages(
	api: VisageApi,
	token: Token,
	layerIds: string[],
): Promise<void> {
	if (game.user?.isGM) {
		await api.revert(token);
		return;
	}

	for (const layerId of layerIds) {
		if (api.isActive(token, layerId)) {
			await api.remove(token, layerId);
		}
	}
}

// While any visage is active, Visage keeps its own image on the token and
// saves other image changes for when the visage is removed. Clearing the
// visages first lets a new image show.
export async function clearVisagesForImageChange(token: Token): Promise<void> {
	const api = getVisageApi();

	if (!api || !hasActiveStack(token)) {
		return;
	}

	const layerIds = api
		.getAvailable(token)
		.filter((visage) => api.isActive(token, visage.id))
		.map((visage) => visage.id);

	await revertVisages(api, token, layerIds);
}
