import type { JSX } from "jsx-dom";
import {
	buildFullRingPath,
	clientPointToWheelOffset,
	computeSliceGeometry,
	findSliceAtOffset,
} from "@/tokens/capabilities/_components/imageWheel/geometry";
import { createWheelItem } from "@/tokens/capabilities/_components/imageWheel/item";
import type {
	BuiltRing,
	Point,
	RingLayout,
	WheelEntry,
	WheelRing,
	WheelSlice,
} from "@/tokens/capabilities/_components/imageWheel/types";

function createRingBandPath(
	innerRadius: number,
	outerRadius: number,
): JSX.Element {
	return (
		<path
			className="fast-flip-image-wheel__band"
			d={buildFullRingPath(innerRadius, outerRadius)}
		/>
	);
}

function createSliceBackgroundPath(
	pathData: string,
	className: string | undefined,
): JSX.Element | undefined {
	if (!className) {
		return undefined;
	}

	return (
		<path
			className={["fast-flip-image-wheel__slice-bg", className]}
			d={pathData}
		/>
	);
}

function buildWheelSlice<T extends WheelEntry>(
	entry: T,
	ring: RingLayout<T>,
	sliceIndex: number,
	center: Point,
): { slice: WheelSlice<T>; background: JSX.Element | undefined } {
	const { pathData, thumbnailOrigin } = computeSliceGeometry(
		ring.innerRadius,
		ring.outerRadius,
		sliceIndex,
		ring.entries.length,
		center,
	);
	const background = createSliceBackgroundPath(pathData, entry.className);
	const item = createWheelItem(entry, thumbnailOrigin);

	return {
		slice: { entry, pathData, item },
		background,
	};
}

function buildRing<T extends WheelEntry>(
	ring: RingLayout<T>,
	center: Point,
): BuiltRing<T> {
	const builtSlices = ring.entries.map((entry, index) =>
		buildWheelSlice(entry, ring, index, center),
	);

	return {
		wheelRing: {
			innerRadius: ring.innerRadius,
			outerRadius: ring.outerRadius,
			slices: builtSlices.map(({ slice }) => slice),
		},
		band: createRingBandPath(ring.innerRadius, ring.outerRadius),
		backgrounds: builtSlices.flatMap(({ background }) =>
			background ? [background] : [],
		),
		items: builtSlices.map(({ slice }) => slice.item),
	};
}

export function buildWheelLayers<T extends WheelEntry>(
	rings: RingLayout<T>[],
	center: Point,
): {
	wheelRings: WheelRing<T>[];
	bands: JSX.Element[];
	sliceBackgrounds: JSX.Element[];
	items: JSX.Element[];
} {
	const built = rings.map((ring) => buildRing(ring, center));

	return {
		wheelRings: built.map((ring) => ring.wheelRing),
		bands: built.map((ring) => ring.band),
		sliceBackgrounds: built.flatMap((ring) => ring.backgrounds),
		items: built.flatMap((ring) => ring.items),
	};
}

function bindHitAreaEvents<T extends WheelEntry>(
	hitArea: SVGPathElement,
	wheelRings: WheelRing<T>[],
	svgRadius: number,
	setHovered: (slice: WheelSlice<T> | undefined) => void,
): void {
	const onPointerMove = (event: PointerEvent) => {
		const svg = hitArea.ownerSVGElement;
		if (!svg) {
			return;
		}

		const offset = clientPointToWheelOffset(
			svg,
			svgRadius,
			event.clientX,
			event.clientY,
		);
		if (!offset) {
			setHovered(undefined);
			return;
		}

		setHovered(findSliceAtOffset(wheelRings, offset, true));
	};

	hitArea.addEventListener("pointerenter", onPointerMove);
	hitArea.addEventListener("pointermove", onPointerMove);
	hitArea.addEventListener("pointerleave", () => setHovered(undefined));
	hitArea.addEventListener("contextmenu", (event) => event.preventDefault());
}

export function createHitArea<T extends WheelEntry>(
	innerRadius: number,
	outerRadius: number,
	wheelRings: WheelRing<T>[],
	svgRadius: number,
	setHovered: (slice: WheelSlice<T> | undefined) => void,
): JSX.Element {
	return (
		<path
			className="fast-flip-image-wheel__hit-area"
			d={buildFullRingPath(innerRadius, outerRadius)}
			ref={(hitArea) =>
				bindHitAreaEvents(hitArea, wheelRings, svgRadius, setHovered)
			}
		/>
	);
}

export function createRingSvg(
	center: Point,
	svgRadius: number,
	bands: JSX.Element[],
	sliceBackgrounds: JSX.Element[],
	highlight: JSX.Element,
	hitArea: JSX.Element,
): JSX.Element {
	return (
		// biome-ignore lint/a11y/noSvgWithoutTitle: not needed
		<svg
			className="fast-flip-image-wheel__ring"
			width={svgRadius * 2}
			height={svgRadius * 2}
			viewBox={`${-svgRadius} ${-svgRadius} ${svgRadius * 2} ${svgRadius * 2}`}
			style={{ left: center.x - svgRadius, top: center.y - svgRadius }}
		>
			{bands}
			{sliceBackgrounds}
			{highlight}
			{hitArea}
		</svg>
	);
}
