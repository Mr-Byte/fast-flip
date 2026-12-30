import type { JSX } from "jsx-dom";
import {
	createCaption,
	hasCaptionText,
} from "@/tokens/capabilities/_components/imageWheel/caption";
import {
	CAPTION_GAP,
	findSliceAtOffset,
	layoutRings,
	RING_PADDING,
	TOKEN_CLEARANCE,
} from "@/tokens/capabilities/_components/imageWheel/geometry";
import { createHighlight } from "@/tokens/capabilities/_components/imageWheel/highlight";
import { HOVERED_ITEM_CLASS } from "@/tokens/capabilities/_components/imageWheel/item";
import {
	buildWheelLayers,
	createHitArea,
	createRingSvg,
} from "@/tokens/capabilities/_components/imageWheel/ring";
import type {
	CaptionController,
	HighlightController,
	ImageWheelProps,
	Point,
	WheelEntry,
	WheelRing,
	WheelSlice,
} from "@/tokens/capabilities/_components/imageWheel/types";

export type { WheelEntry } from "@/tokens/capabilities/_components/imageWheel/types";

function safeDecodeURIComponent(value: string): string {
	try {
		return decodeURIComponent(value);
	} catch {
		return value;
	}
}

export const isSameImage = (first: string, second: string): boolean =>
	safeDecodeURIComponent(first) === safeDecodeURIComponent(second);

function createHoverController<T extends WheelEntry>(
	highlight: HighlightController,
	caption: CaptionController | undefined,
	onHover: (entry: T | undefined) => void,
): (slice: WheelSlice<T> | undefined) => void {
	let hoveredSlice: WheelSlice<T> | undefined;

	return (slice) => {
		if (hoveredSlice === slice) {
			return;
		}

		hoveredSlice?.item.classList.remove(HOVERED_ITEM_CLASS);
		hoveredSlice = slice;

		if (!slice) {
			highlight.clear();
			caption?.clear();
			onHover(undefined);
			return;
		}

		slice.item.classList.add(HOVERED_ITEM_CLASS);
		highlight.show(slice.pathData, slice.entry.highlightClassName);
		caption?.show(slice.entry);
		onHover(slice.entry);
	};
}

function seedHoverFromCursor<T extends WheelEntry>(
	cursor: Point | undefined,
	center: Point,
	wheelRings: WheelRing<T>[],
	setHovered: (slice: WheelSlice<T> | undefined) => void,
): void {
	if (!cursor || !Number.isFinite(cursor.x) || !Number.isFinite(cursor.y)) {
		return;
	}

	const offset = { x: cursor.x - center.x, y: cursor.y - center.y };
	setHovered(findSliceAtOffset(wheelRings, offset, false));
}

export function createImageWheel(): JSX.Element {
	return <div className="fast-flip-image-wheel" role="listbox" />;
}

export function disposeImageWheel(wheel: Element): void {
	for (const video of Array.from(wheel.querySelectorAll("video"))) {
		video.pause();
		video.removeAttribute("src");
		video.load();
	}
}

export function populateImageWheel<T extends WheelEntry>(
	wheel: Element,
	{ entries, cx, cy, tokenRadius, cursor, onHover }: ImageWheelProps<T>,
): void {
	if (entries.length === 0) {
		return;
	}

	const center: Point = { x: cx, y: cy };
	const firstInnerRadius = tokenRadius + TOKEN_CLEARANCE;
	const rings = layoutRings(entries, firstInnerRadius);
	const outerRadius = rings[rings.length - 1]?.outerRadius ?? 0;
	const svgRadius = outerRadius + RING_PADDING;

	const { wheelRings, bands, sliceBackgrounds, items } = buildWheelLayers(
		rings,
		center,
	);
	const highlight = createHighlight();
	const caption = entries.some(hasCaptionText)
		? createCaption(center.x, center.y + outerRadius + CAPTION_GAP)
		: undefined;
	const setHovered = createHoverController(highlight, caption, onHover);

	const hitArea = createHitArea(
		firstInnerRadius,
		outerRadius,
		wheelRings,
		svgRadius,
		setHovered,
	);
	const ringSvg = createRingSvg(
		center,
		svgRadius,
		bands,
		sliceBackgrounds,
		highlight.element,
		hitArea,
	);

	wheel.appendChild(ringSvg);
	wheel.appendChild(
		<div className="fast-flip-image-wheel__thumbs">{items}</div>,
	);

	if (caption) {
		wheel.appendChild(caption.element);
	}

	seedHoverFromCursor(cursor, center, wheelRings, setHovered);
}
