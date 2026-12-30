import type {
	Point,
	RingBand,
	RingLayout,
	SliceGeometry,
	WheelEntry,
	WheelRing,
	WheelSlice,
} from "@/tokens/capabilities/_components/imageWheel/types";

export const THUMBNAIL_SIZE = 84;
export const SLICE_PADDING = 10;
export const RING_THICKNESS = THUMBNAIL_SIZE + 2 * SLICE_PADDING;
export const TOKEN_CLEARANCE = 8;
export const CAPTION_GAP = 8;
export const RING_GAP = 4;
export const RING_PADDING = 12;

const FULL_CIRCLE = 2 * Math.PI;
const TOP_ANGLE = -Math.PI / 2;

function polarToSvgPoint(radius: number, angle: number): string {
	return `${radius * Math.cos(angle)},${radius * Math.sin(angle)}`;
}

export function buildFullRingPath(
	innerRadius: number,
	outerRadius: number,
): string {
	return `
		M ${outerRadius},0 A ${outerRadius} ${outerRadius} 0 1 1 ${-outerRadius},0
		A ${outerRadius} ${outerRadius} 0 1 1 ${outerRadius},0 Z
		M ${innerRadius},0 A ${innerRadius} ${innerRadius} 0 1 0 ${-innerRadius},0
		A ${innerRadius} ${innerRadius} 0 1 0 ${innerRadius},0 Z
	`;
}

export function buildSliceWedgePath(
	innerRadius: number,
	outerRadius: number,
	startAngle: number,
	endAngle: number,
): string {
	if (endAngle - startAngle >= FULL_CIRCLE) {
		return buildFullRingPath(innerRadius, outerRadius);
	}

	return `
		M ${polarToSvgPoint(innerRadius, startAngle)} A ${innerRadius} ${innerRadius} 0 0 1 ${polarToSvgPoint(innerRadius, endAngle)}
		L ${polarToSvgPoint(outerRadius, endAngle)}
		A ${outerRadius} ${outerRadius} 0 0 0 ${polarToSvgPoint(outerRadius, startAngle)}
		Z
	`;
}

function maxEntriesForRingRadius(midRadius: number): number {
	const halfChord = RING_THICKNESS / (2 * midRadius);
	if (halfChord >= 1) {
		return 1;
	}

	return Math.max(1, Math.floor(Math.PI / Math.asin(halfChord)));
}

function expandRingBandsToFit(
	entryCount: number,
	firstInnerRadius: number,
): RingBand[] {
	const bands: RingBand[] = [];
	let innerRadius = firstInnerRadius;
	let totalCapacity = 0;

	while (totalCapacity < entryCount) {
		const outerRadius = innerRadius + RING_THICKNESS;
		const capacity = maxEntriesForRingRadius(innerRadius + RING_THICKNESS / 2);

		bands.push({ innerRadius, outerRadius, capacity });
		totalCapacity += capacity;
		innerRadius = outerRadius + RING_GAP;
	}

	return bands;
}

function allocateRemainderSlots(
	counts: number[],
	quotas: number[],
	remaining: number,
): number[] {
	if (remaining <= 0) {
		return counts;
	}

	const result = [...counts];
	const highestRemainders = quotas
		.map((quota, index) => ({ index, remainder: quota - Math.floor(quota) }))
		.sort((first, second) => second.remainder - first.remainder)
		.slice(0, remaining);

	for (const { index } of highestRemainders) {
		result[index] = (result[index] ?? 0) + 1;
	}

	return result;
}

function distributeEntriesAcrossBands(
	totalCount: number,
	bands: RingBand[],
): number[] {
	const extraEntries = totalCount - bands.length;
	const extraCapacity = bands.reduce((sum, band) => sum + band.capacity - 1, 0);
	const quotas = bands.map((band) =>
		extraCapacity > 0
			? (extraEntries * (band.capacity - 1)) / extraCapacity
			: 0,
	);
	const baseCounts = quotas.map((quota) => 1 + Math.floor(quota));
	const assigned = baseCounts.reduce((sum, count) => sum + count, 0);

	return allocateRemainderSlots(baseCounts, quotas, totalCount - assigned);
}

function assignEntriesToBands<T>(
	entries: T[],
	bands: RingBand[],
	counts: number[],
): RingLayout<T>[] {
	let offset = 0;

	return bands.map(({ innerRadius, outerRadius }, index) => {
		const count = counts[index] ?? 0;
		const ringEntries = entries.slice(offset, offset + count);

		offset += count;
		return { innerRadius, outerRadius, entries: ringEntries };
	});
}

export function layoutRings<T>(
	entries: T[],
	firstInnerRadius: number,
): RingLayout<T>[] {
	const bands = expandRingBandsToFit(entries.length, firstInnerRadius);
	const counts = distributeEntriesAcrossBands(entries.length, bands);

	return assignEntriesToBands(entries, bands, counts);
}

export function computeSliceGeometry(
	innerRadius: number,
	outerRadius: number,
	sliceIndex: number,
	sliceCount: number,
	center: Point,
): SliceGeometry {
	const step = FULL_CIRCLE / sliceCount;
	const midRadius = (innerRadius + outerRadius) / 2;
	const centerAngle = TOP_ANGLE + sliceIndex * step;
	const startAngle = TOP_ANGLE + (sliceIndex - 0.5) * step;
	const endAngle = TOP_ANGLE + (sliceIndex + 0.5) * step;

	return {
		pathData: buildSliceWedgePath(
			innerRadius,
			outerRadius,
			startAngle,
			endAngle,
		),
		thumbnailOrigin: {
			x: center.x + midRadius * Math.cos(centerAngle) - THUMBNAIL_SIZE / 2,
			y: center.y + midRadius * Math.sin(centerAngle) - THUMBNAIL_SIZE / 2,
		},
	};
}

function normalizeAngleToSliceIndex(angle: number, sliceCount: number): number {
	const step = FULL_CIRCLE / sliceCount;
	const offset = angle - (TOP_ANGLE - step / 2);
	const normalized = ((offset % FULL_CIRCLE) + FULL_CIRCLE) % FULL_CIRCLE;

	return Math.floor(normalized / step) % sliceCount;
}

function findRingForRadius<T extends WheelEntry>(
	wheelRings: WheelRing<T>[],
	radius: number,
): WheelRing<T> | undefined {
	return (
		wheelRings.find(
			(candidate) => radius <= candidate.outerRadius + RING_GAP / 2,
		) ?? wheelRings[wheelRings.length - 1]
	);
}

export function findSliceAtOffset<T extends WheelEntry>(
	wheelRings: WheelRing<T>[],
	offset: Point,
	clampToBounds: boolean,
): WheelSlice<T> | undefined {
	const firstRing = wheelRings[0];
	const lastRing = wheelRings[wheelRings.length - 1];
	if (!firstRing || !lastRing) {
		return undefined;
	}

	const rawRadius = Math.hypot(offset.x, offset.y);
	const isOutsideWheel =
		rawRadius < firstRing.innerRadius || rawRadius > lastRing.outerRadius;
	if (!clampToBounds && isOutsideWheel) {
		return undefined;
	}

	const clampedRadius = Math.min(
		lastRing.outerRadius,
		Math.max(firstRing.innerRadius, rawRadius),
	);
	const ring = findRingForRadius(wheelRings, clampedRadius);
	if (!ring) {
		return undefined;
	}

	const angle = Math.atan2(offset.y, offset.x);
	return ring.slices[normalizeAngleToSliceIndex(angle, ring.slices.length)];
}

export function clientPointToWheelOffset(
	ringSvg: Element,
	svgRadius: number,
	clientX: number,
	clientY: number,
): Point | undefined {
	const rect = ringSvg.getBoundingClientRect();
	if (rect.width <= 0 || rect.height <= 0) {
		return undefined;
	}

	return {
		x:
			(clientX - (rect.left + rect.width / 2)) * ((svgRadius * 2) / rect.width),
		y:
			(clientY - (rect.top + rect.height / 2)) *
			((svgRadius * 2) / rect.height),
	};
}
