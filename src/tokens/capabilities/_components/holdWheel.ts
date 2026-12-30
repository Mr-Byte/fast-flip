import { MODULE_NAME } from "@/common/constants";
import { normalizeKeys } from "@/common/keyboard";
import {
	createImageWheel,
	disposeImageWheel,
	populateImageWheel,
	type WheelEntry,
} from "@/tokens/capabilities/_components/imageWheel";

import Hooks = foundry.helpers.Hooks;
type Token = foundry.canvas.placeables.Token;
type KeybindingActionBinding =
	foundry.helpers.interaction.ClientKeybindings.KeybindingActionBinding;

const KEY_CHECK_INTERVAL_MS = 250;
const REPEAT_WATCHDOG_TIMEOUT_MS = 1500;

export type HoldWheelOptions<T extends WheelEntry> = {
	keybindName: string;
	isEnabled: () => boolean;
	minEntries: number;
	loadEntries: (token: Token) => Promise<T[]>;
	onPick: (token: Token, entry: T) => Promise<void>;
	failureMessage: string;
};

export type HoldWheelHandlers = Pick<
	foundry.helpers.interaction.ClientKeybindings.KeybindingActionConfig,
	"onDown" | "onUp"
>;

let anyWheelOpen = false;

function getBindings(bindingId: string): KeybindingActionBinding[] {
	return game.keybindings?.bindings?.get(bindingId) ?? [];
}

function matchesAnyBindingKey(
	bindings: KeybindingActionBinding[],
	code: string,
): boolean {
	return bindings.some((binding) => binding.key === code);
}

function isAnyBindingHeld(
	bindings: KeybindingActionBinding[],
	downKeys: Set<string>,
): boolean {
	if (bindings.length === 0) {
		return true;
	}

	return bindings.some((binding) => {
		const requiredKeys = new Set([binding.key, ...(binding.modifiers ?? [])]);
		return requiredKeys.isSubsetOf(downKeys);
	});
}

function isControllableToken(token: Token | undefined): token is Token {
	return Boolean(token && !token.destroyed && token.isOwner && token.actor);
}

export function createHoldWheel<T extends WheelEntry>(
	options: HoldWheelOptions<T>,
): HoldWheelHandlers {
	const bindingId = `${MODULE_NAME}.${options.keybindName}`;

	let openWheel: Element | null = null;
	let openToken: Token | undefined;
	let hoveredEntry: T | undefined;
	let keyClearInterval: NodeJS.Timeout | undefined;
	let repeatWatchdogArmed = false;
	let lastRepeatAt = 0;

	const clearKeyInterval = () => {
		if (keyClearInterval === undefined) {
			return;
		}

		clearInterval(keyClearInterval);
		keyClearInterval = undefined;
	};

	const onEscape = (event: KeyboardEvent) => {
		if (event.key !== "Escape") {
			return;
		}

		event.preventDefault();
		event.stopImmediatePropagation();
		closeWheel(false);
	};

	const onCanvasTearDown = () => {
		closeWheel(false);
	};

	const onWindowBlur = () => {
		closeWheel(false);
	};

	const onRepeatProbe = (event: KeyboardEvent) => {
		const bindings = getBindings(bindingId);
		const isWheelKey = matchesAnyBindingKey(bindings, event.code);

		if (!isWheelKey) {
			repeatWatchdogArmed = false;
			return;
		}

		if (!event.repeat) {
			return;
		}

		repeatWatchdogArmed = true;
		lastRepeatAt = Date.now();
	};

	const isRepeatWatchdogExpired = () =>
		repeatWatchdogArmed &&
		Date.now() - lastRepeatAt > REPEAT_WATCHDOG_TIMEOUT_MS;

	const checkHeldKeyState = () => {
		if (isRepeatWatchdogExpired()) {
			closeWheel(false);
			return;
		}

		const bindings = getBindings(bindingId);
		const downKeys = normalizeKeys(game.keyboard?.downKeys);
		if (!isAnyBindingHeld(bindings, downKeys)) {
			closeWheel(true);
		}
	};

	const attachWheelListeners = () => {
		window.addEventListener("keydown", onEscape, true);
		window.addEventListener("keydown", onRepeatProbe, true);
		window.addEventListener("blur", onWindowBlur);
		Hooks.once("canvasTearDown", onCanvasTearDown);

		clearKeyInterval();
		keyClearInterval = setInterval(checkHeldKeyState, KEY_CHECK_INTERVAL_MS);
	};

	const detachWheelListeners = () => {
		clearKeyInterval();
		window.removeEventListener("keydown", onEscape, true);
		window.removeEventListener("keydown", onRepeatProbe, true);
		window.removeEventListener("blur", onWindowBlur);
		Hooks.off("canvasTearDown", onCanvasTearDown);
	};

	return {
		onDown: () => void openHoldWheel(),
		onUp: (context) => closeWheel(context?.event?.isTrusted ?? true),
	};

	async function openHoldWheel(): Promise<void> {
		if (anyWheelOpen || !options.isEnabled()) {
			return;
		}

		const token = game.canvas?.tokens?.controlled?.[0];
		if (!isControllableToken(token)) {
			return;
		}

		const hud = document.getElementById("hud");
		if (!hud) {
			return;
		}

		const wheel = createImageWheel();
		hud.appendChild(wheel);
		anyWheelOpen = true;
		openWheel = wheel;
		openToken = token;
		hoveredEntry = undefined;
		repeatWatchdogArmed = false;

		attachWheelListeners();

		const entries = await options.loadEntries(token).catch((error) => {
			console.error(
				"Fast Flip! Token Tools | Failed to load the wheel entries.",
				error,
			);

			return [];
		});

		if (!wheel.isConnected) {
			return;
		}

		if (token.destroyed || entries.length < options.minEntries) {
			closeWheel(false);
			return;
		}

		populateImageWheel(wheel, {
			entries,
			cx: token.center.x,
			cy: token.center.y,
			tokenRadius: Math.hypot(token.w, token.h) / 2,
			cursor: game.canvas?.mousePosition,
			onHover: (entry) => {
				hoveredEntry = entry;
			},
		});
	}

	function closeWheel(select: boolean): void {
		if (!openWheel) {
			return;
		}

		detachWheelListeners();

		const token = openToken;
		const entry = hoveredEntry;
		disposeImageWheel(openWheel);
		openWheel.remove();
		openWheel = null;
		openToken = undefined;
		hoveredEntry = undefined;
		anyWheelOpen = false;

		if (!select || !entry || !isControllableToken(token)) {
			return;
		}

		options
			.onPick(token, entry)
			.catch((error) =>
				console.error(
					`Fast Flip! Token Tools | ${options.failureMessage}`,
					error,
				),
			);
	}
}
