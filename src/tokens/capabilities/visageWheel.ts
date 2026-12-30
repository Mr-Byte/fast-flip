import { LOCALIZATION } from "@/common/constants";
import type { Settings } from "@/common/settings";
import type {
	VisageApi,
	VisageChanges,
	VisageEffect,
	VisageEntry,
	VisageLight,
	VisageMode,
	VisageRing,
	VisageScope,
} from "@/common/types/visage";
import {
	getVisageApi,
	hasActiveStack,
	isVisageActive,
	revertVisages,
	VISAGE_MODULE_ID,
} from "@/common/visage";
import { createHoldWheel } from "@/tokens/capabilities/_components/holdWheel";
import type { WheelEntry } from "@/tokens/capabilities/_components/imageWheel";
import type { Capability } from "@/tokens/capabilities/capability";

type Token = foundry.canvas.placeables.Token;

const KEYBIND_NAME = "pickVisage";

const REVERT_ICON = "fa-solid fa-rotate-left";
const REMOVE_ICON = "fa-solid fa-xmark";
const IDENTITY_ICON = "fa-solid fa-masks-theater";
const OVERLAY_ICON = "fa-solid fa-layer-group";

const IDENTITY_CLASS = "fast-flip-image-wheel__slice--identity";
const OVERLAY_CLASS = "fast-flip-image-wheel__slice--overlay";
const LOCAL_CLASS = "fast-flip-image-wheel__slice--local";
const GLOBAL_CLASS = "fast-flip-image-wheel__slice--global";
const ACTION_CLASS = "fast-flip-image-wheel__slice--action";
const REMOVE_CLASS = "fast-flip-image-wheel__slice--remove";
const REMOVE_HIGHLIGHT_CLASS = "fast-flip-image-wheel__highlight--danger";

const QUERY_STRING_AFTER_EXTENSION = /\.[a-z0-9]{2,5}\?/i;

type VisageIconDescriptor = {
	icon: string;
	iconColor?: string;
};

type VisageWheelEntry = WheelEntry &
	(
		| { kind: "revert"; layerIds: string[] }
		| { kind: "visage"; id: string; mode: VisageMode; scope: VisageScope }
	);

export default function visageWheel(settings: Settings): Capability {
	if (!isVisageActive()) {
		return { hudButtonGroups: [] };
	}

	let warnedMissingApi = false;

	const hasApi = (): boolean => {
		if (getVisageApi()) {
			return true;
		}

		if (!warnedMissingApi) {
			warnedMissingApi = true;
			console.warn(
				"Fast Flip! Token Tools | Visage is active but its API is missing or has changed. The visage wheel is disabled.",
			);
		}

		return false;
	};

	const handlers = createHoldWheel<VisageWheelEntry>({
		keybindName: KEYBIND_NAME,
		isEnabled: () => settings.allowVisageWheel && !isLockedToGM() && hasApi(),
		minEntries: 1,
		loadEntries: async (token) => {
			const api = getVisageApi();

			return api ? buildEntries(api, token, settings.visageWheelTag) : [];
		},
		onPick: async (token, entry) => {
			const api = getVisageApi();
			if (!api) {
				return;
			}

			if (entry.kind === "revert") {
				await revertVisages(api, token, entry.layerIds);
				return;
			}

			if (api.isActive(token, entry.id)) {
				await api.remove(token, entry.id);
				return;
			}

			await api.apply(token, entry.id);
		},
		failureMessage: "Failed to change the token's visage.",
	});

	return {
		hudButtonGroups: [],
		keybinds: [
			{
				name: KEYBIND_NAME,
				config: {
					name: LOCALIZATION.KEYBINDS_PICK_VISAGE_HOTKEY,
					hint: LOCALIZATION.KEYBINDS_PICK_VISAGE_HINT,
					editable: [{ key: "KeyV" }],
					...handlers,
					precedence: CONST.KEYBINDING_PRECEDENCE.NORMAL,
					restricted: false,
					reservedModifiers: [],
					repeat: false,
				},
			},
		],
	};
}

function isLockedToGM(): boolean {
	if (game.user?.isGM) {
		return false;
	}

	try {
		return game.settings?.get(VISAGE_MODULE_ID, "gmOnlyMode") ?? false;
	} catch {
		return false;
	}
}

function matchesWheelTag(visage: VisageEntry, wantedTag: string): boolean {
	if (visage.type === "local" || !wantedTag) {
		return true;
	}

	return (visage.tags ?? []).some(
		(visageTag) => visageTag.trim().toLowerCase() === wantedTag,
	);
}

function resolveVisageMode(visage: VisageEntry): VisageMode {
	return visage.mode ?? (visage.type === "local" ? "identity" : "overlay");
}

function buildVisageClassName(
	mode: VisageMode,
	scope: VisageScope,
	active: boolean,
): string {
	return [
		mode === "overlay" ? OVERLAY_CLASS : IDENTITY_CLASS,
		scope === "global" ? GLOBAL_CLASS : LOCAL_CLASS,
		active ? REMOVE_CLASS : "",
	]
		.filter(Boolean)
		.join(" ");
}

function toVisageWheelEntry(
	api: VisageApi,
	token: Token,
	visage: VisageEntry,
	removeLabel: string,
): Extract<VisageWheelEntry, { kind: "visage" }> {
	const mode = resolveVisageMode(visage);
	const scope = visage.type;
	const active = api.isActive(token, visage.id);
	const image = representativeImage(api, visage);

	return {
		kind: "visage",
		id: visage.id,
		mode,
		scope,
		label: visage.label,
		sublabel: typeSublabel(mode, scope),
		active,
		badgeIcon: mode === "overlay" ? OVERLAY_ICON : IDENTITY_ICON,
		className: buildVisageClassName(mode, scope, active),
		...(active
			? {
					hoverActionLabel: removeLabel,
					hoverOverlayIcon: REMOVE_ICON,
					highlightClassName: REMOVE_HIGHLIGHT_CLASS,
				}
			: {}),
		...(image ? { image } : visageIcon(visage.changes, mode)),
	};
}

function createRevertEntry(layerIds: string[]): VisageWheelEntry {
	return {
		kind: "revert",
		layerIds,
		label: game.i18n?.localize(LOCALIZATION.TEXT_VISAGE_WHEEL_REVERT) ?? "",
		icon: REVERT_ICON,
		active: false,
		className: ACTION_CLASS,
	};
}

function buildEntries(
	api: VisageApi,
	token: Token,
	tag: string,
): VisageWheelEntry[] {
	const wantedTag = tag.trim().toLowerCase();
	const availableVisages = api.getAvailable(token);
	const removeLabel =
		game.i18n?.localize(LOCALIZATION.TEXT_VISAGE_WHEEL_REMOVE) ?? "";

	const entries: VisageWheelEntry[] = availableVisages
		.filter((visage) => !visage.deleted && matchesWheelTag(visage, wantedTag))
		.map((visage) => toVisageWheelEntry(api, token, visage, removeLabel))
		.sort(compareVisageEntries);

	const activeLayerIds = availableVisages
		.filter((visage) => api.isActive(token, visage.id))
		.map((visage) => visage.id);

	const canRevert = game.user?.isGM
		? hasActiveStack(token)
		: activeLayerIds.length > 0;

	if (canRevert) {
		entries.unshift(createRevertEntry(activeLayerIds));
	}

	return entries;
}

function compareVisageEntries(
	first: Extract<VisageWheelEntry, { kind: "visage" }>,
	second: Extract<VisageWheelEntry, { kind: "visage" }>,
): number {
	const modeOrder =
		(first.mode === "identity" ? 0 : 1) - (second.mode === "identity" ? 0 : 1);
	if (modeOrder !== 0) {
		return modeOrder;
	}

	const scopeOrder =
		(first.scope === "local" ? 0 : 1) - (second.scope === "local" ? 0 : 1);
	if (scopeOrder !== 0) {
		return scopeOrder;
	}

	return (first.label ?? "").localeCompare(second.label ?? "");
}

function typeSublabel(mode: VisageMode, scope: VisageScope): string {
	const key =
		mode === "identity"
			? scope === "local"
				? LOCALIZATION.TEXT_VISAGE_WHEEL_LOCAL_IDENTITY
				: LOCALIZATION.TEXT_VISAGE_WHEEL_GLOBAL_IDENTITY
			: scope === "local"
				? LOCALIZATION.TEXT_VISAGE_WHEEL_LOCAL_OVERLAY
				: LOCALIZATION.TEXT_VISAGE_WHEEL_GLOBAL_OVERLAY;

	return game.i18n?.localize(key) ?? "";
}

function lightIcon(
	light: VisageLight | null | undefined,
): VisageIconDescriptor | undefined {
	const emitsLight =
		light && (light.active || (light.dim ?? 0) > 0 || (light.bright ?? 0) > 0);
	if (!emitsLight) {
		return undefined;
	}

	const animationType = light.animation?.type?.toLowerCase();
	const icon =
		animationType === "torch" || animationType === "flame"
			? "fa-solid fa-fire-flame-curved"
			: "fa-solid fa-lightbulb";

	return light.color ? { icon, iconColor: light.color } : { icon };
}

function ringIcon(
	ring: VisageRing | null | undefined,
): VisageIconDescriptor | undefined {
	if (!ring?.enabled) {
		return undefined;
	}

	const ringColor = ring.colors?.ring;
	return ringColor
		? { icon: "fa-solid fa-circle-dot", iconColor: ringColor }
		: { icon: "fa-solid fa-circle-dot" };
}

function effectsIcon(
	effects: VisageEffect[] | null | undefined,
): VisageIconDescriptor | undefined {
	const activeEffects = (effects ?? []).filter((effect) => !effect.disabled);
	if (activeEffects.length === 0) {
		return undefined;
	}

	const visual = activeEffects.find((effect) => effect.type === "visual");
	if (visual) {
		return visual.tint
			? { icon: "fa-solid fa-wand-magic-sparkles", iconColor: visual.tint }
			: { icon: "fa-solid fa-wand-magic-sparkles" };
	}

	if (activeEffects.some((effect) => effect.type === "tmfx")) {
		return { icon: "fa-solid fa-bolt" };
	}

	if (activeEffects.some((effect) => effect.type === "audio")) {
		return { icon: "fa-solid fa-volume-high" };
	}

	if (activeEffects.some((effect) => effect.type === "macro")) {
		return { icon: "fa-solid fa-scroll" };
	}

	return undefined;
}

function dispositionIcon(
	disposition: number | null | undefined,
): VisageIconDescriptor | undefined {
	switch (disposition) {
		case 1:
			return {
				icon: "fa-solid fa-face-smile",
				iconColor: "var(--visage-friendly, #00ffff)",
			};
		case 0:
			return {
				icon: "fa-solid fa-scale-balanced",
				iconColor: "var(--visage-neutral, #ffff00)",
			};
		case -1:
			return {
				icon: "fa-solid fa-skull",
				iconColor: "var(--visage-hostile, #ff4444)",
			};
		case -2:
			return {
				icon: "fa-solid fa-user-secret",
				iconColor: "var(--visage-secret, #ff66ff)",
			};
		default:
			return undefined;
	}
}

function mirrorIcon(
	mirrorX: boolean | null | undefined,
	mirrorY: boolean | null | undefined,
): VisageIconDescriptor | undefined {
	if (mirrorX == null && mirrorY == null) {
		return undefined;
	}

	if (mirrorX != null && mirrorY != null) {
		return { icon: "fa-solid fa-arrows-up-down-left-right" };
	}

	return {
		icon: mirrorX != null ? "fa-solid fa-left-right" : "fa-solid fa-up-down",
	};
}

function visageIcon(
	changes: VisageChanges | undefined,
	mode: VisageMode,
): VisageIconDescriptor {
	if (!changes) {
		return { icon: mode === "overlay" ? OVERLAY_ICON : IDENTITY_ICON };
	}

	const primaryIcon =
		lightIcon(changes.light) ??
		ringIcon(changes.ring) ??
		effectsIcon(changes.effects) ??
		dispositionIcon(changes.disposition);
	if (primaryIcon) {
		return primaryIcon;
	}

	if (
		changes.width != null ||
		changes.height != null ||
		changes.depth != null
	) {
		return { icon: "fa-solid fa-maximize" };
	}

	if (changes.scale != null) {
		return {
			icon:
				changes.scale < 1
					? "fa-solid fa-magnifying-glass-minus"
					: "fa-solid fa-magnifying-glass-plus",
		};
	}

	const orientation = mirrorIcon(changes.mirrorX, changes.mirrorY);
	if (orientation) {
		return orientation;
	}

	if (changes.lockRotation != null) {
		return {
			icon: changes.lockRotation ? "fa-solid fa-lock" : "fa-solid fa-lock-open",
		};
	}

	if (changes.alpha != null) {
		return {
			icon: changes.alpha < 1 ? "fa-solid fa-ghost" : "fa-solid fa-eye",
		};
	}

	if (changes.portrait) {
		return { icon: "fa-solid fa-image-portrait" };
	}

	if (changes.name) {
		return { icon: "fa-solid fa-id-card" };
	}

	return { icon: mode === "overlay" ? OVERLAY_ICON : IDENTITY_ICON };
}

function isWildcardPath(path: string): boolean {
	if (path.includes("*")) {
		return true;
	}

	return path.includes("?") && !QUERY_STRING_AFTER_EXTENSION.test(path);
}

function representativeImage(
	api: VisageApi,
	visage: VisageEntry,
): string | undefined {
	const image =
		api.Data?.getRepresentativeImage?.(visage.changes) ||
		visage.changes?.texture?.src ||
		"";

	if (!image || isWildcardPath(image)) {
		return undefined;
	}

	return image;
}
