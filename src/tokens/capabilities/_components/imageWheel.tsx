import VideoHelper = foundry.helpers.media.VideoHelper;

const THUMBNAIL_SIZE = 84;
// Space between a thumbnail and the edges of its slice.
const SLICE_PADDING = 10;
const TOKEN_CLEARANCE = 8;
const CAPTION_GAP = 8;
const RING_GAP = 4;

// A slice shows its image when set, otherwise its Font Awesome icon.
export type WheelEntry = {
	image?: string;
	icon?: string;
	label?: string;
	active: boolean;
	className?: string;
};

type ImageWheelProps<T extends WheelEntry> = {
	entries: T[];
	cx: number;
	cy: number;
	tokenRadius: number;
	onHover: (entry: T | undefined) => void;
};

export const isSameImage = (first: string, second: string): boolean =>
	decodeURIComponent(first) === decodeURIComponent(second);

const polarPoint = (radius: number, angle: number): string =>
	`${(radius * Math.cos(angle)).toFixed(2)},${(radius * Math.sin(angle)).toFixed(2)}`;

// A full ring, for a ring's band or a ring with one entry. An arc whose ends
// meet draws nothing, so each circle is two half arcs. The inner circle runs the other
// way, which leaves a hole under the default nonzero fill rule.
function ringPath(innerRadius: number, outerRadius: number): string {
	return `
		M ${outerRadius},0 A ${outerRadius} ${outerRadius} 0 1 1 ${-outerRadius},0
		A ${outerRadius} ${outerRadius} 0 1 1 ${outerRadius},0 Z
		M ${innerRadius},0 A ${innerRadius} ${innerRadius} 0 1 0 ${-innerRadius},0
		A ${innerRadius} ${innerRadius} 0 1 0 ${innerRadius},0 Z
	`;
}

function slicePath(
	innerRadius: number,
	outerRadius: number,
	startAngle: number,
	endAngle: number,
): string {
	if (endAngle - startAngle >= 2 * Math.PI) {
		return ringPath(innerRadius, outerRadius);
	}

	return `
		M ${polarPoint(innerRadius, startAngle)} A ${innerRadius} ${innerRadius} 0 0 1 ${polarPoint(innerRadius, endAngle)}
		L ${polarPoint(outerRadius, endAngle)}
		A ${outerRadius} ${outerRadius} 0 0 0 ${polarPoint(outerRadius, startAngle)}
		Z
	`;
}

type Ring<T> = {
	entries: T[];
	innerRadius: number;
	outerRadius: number;
};

type RingLayout = {
	firstInnerRadius: number;
	ringThickness: number;
	// The distance needed between the centers of neighboring thumbnails.
	slotSize: number;
};

// How many thumbnails fit around a circle of this radius without the chord
// between neighbors dropping below the slot size.
function ringCapacity(midRadius: number, slotSize: number): number {
	const halfChord = slotSize / (2 * midRadius);

	if (halfChord >= 1) {
		return 1;
	}

	return Math.max(1, Math.floor(Math.PI / Math.asin(halfChord)));
}

// Rings have a fixed size. Rings are added outside the first until they can
// hold every entry, then the entries are shared so each ring is about as
// full as the others.
function layoutRings<T>(
	entries: T[],
	{ firstInnerRadius, ringThickness, slotSize }: RingLayout,
): Ring<T>[] {
	const shapes: { innerRadius: number; outerRadius: number }[] = [];
	const capacities: number[] = [];
	let innerRadius = firstInnerRadius;
	let room = 0;

	while (room < entries.length) {
		const outerRadius = innerRadius + ringThickness;
		const capacity = ringCapacity(innerRadius + ringThickness / 2, slotSize);

		shapes.push({ innerRadius, outerRadius });
		capacities.push(capacity);
		room += capacity;
		innerRadius = outerRadius + RING_GAP;
	}

	const counts = shareEntries(entries.length, capacities);
	let next = 0;

	return shapes.map((shape, index) => {
		const count = counts[index] ?? 0;
		const ring = { ...shape, entries: entries.slice(next, next + count) };

		next += count;
		return ring;
	});
}

// Every ring gets one entry, so none is left empty. The rest are shared in
// proportion to the space each ring has left, which never puts more on a
// ring than it holds.
function shareEntries(count: number, capacities: number[]): number[] {
	const spare = count - capacities.length;
	const space = capacities.reduce((sum, capacity) => sum + capacity - 1, 0);
	const shares = capacities.map((capacity) =>
		space > 0 ? (spare * (capacity - 1)) / space : 0,
	);
	const counts = shares.map((share) => 1 + Math.floor(share));
	let left = count - counts.reduce((sum, ringCount) => sum + ringCount, 0);

	// Rounding down leaves a few over; give them to the rings that lost the
	// most to rounding.
	const byRemainder = shares
		.map((share, index) => ({ index, remainder: share - Math.floor(share) }))
		.sort((first, second) => second.remainder - first.remainder);

	for (const { index } of byRemainder) {
		if (left <= 0) {
			break;
		}

		counts[index] = (counts[index] ?? 0) + 1;
		left--;
	}

	return counts;
}

function thumbnail(entry: WheelEntry): HTMLElement {
	const { image, icon } = entry;

	if (!image) {
		return (
			<div className="fast-flip-image-wheel__thumb fast-flip-image-wheel__thumb--icon">
				<i className={icon ?? "fa-solid fa-question"} />
			</div>
		) as HTMLElement;
	}

	if (VideoHelper.hasVideoExtension(image)) {
		return (
			<video
				className="fast-flip-image-wheel__thumb"
				src={image}
				autoPlay
				muted
				loop
				playsInline
			/>
		) as HTMLElement;
	}

	return (
		<div
			className="fast-flip-image-wheel__thumb"
			style={{ backgroundImage: `url("${image}")` }}
		/>
	) as HTMLElement;
}

export function createImageWheel(): HTMLElement {
	return (
		<div className="fast-flip-image-wheel" role="listbox" />
	) as HTMLElement;
}

export function populateImageWheel<T extends WheelEntry>(
	wheel: HTMLElement,
	{ entries, cx, cy, tokenRadius, onHover }: ImageWheelProps<T>,
): void {
	// Thumbnails keep one size, so larger tokens fit more on each ring.
	const thumbnailSize = THUMBNAIL_SIZE;
	const ringThickness = thumbnailSize + 2 * SLICE_PADDING;
	// Each slice is at least as wide as the ring is deep, so thumbnails fill
	// their slices.
	const rings = layoutRings(entries, {
		firstInnerRadius: tokenRadius + TOKEN_CLEARANCE,
		ringThickness,
		slotSize: ringThickness,
	});
	const outerRadius = rings[rings.length - 1]?.outerRadius ?? 0;

	// Entries with names get a caption under the ring that follows the hover.
	const caption = entries.some((entry) => entry.label)
		? ((
				<div
					className="fast-flip-image-wheel__caption"
					style={{ left: cx, top: cy + outerRadius + CAPTION_GAP }}
				/>
			) as HTMLElement)
		: undefined;

	const hover = (entry: T | undefined) => {
		if (caption) {
			caption.textContent = entry?.label ?? "";
		}

		onHover(entry);
	};

	const slices = rings.flatMap((ring) => {
		const step = (2 * Math.PI) / ring.entries.length;
		const midRadius = (ring.innerRadius + ring.outerRadius) / 2;

		// The ring is one solid band. Slices sit on top of it and only show
		// when hovered, so rings with different slice counts don't draw
		// dividers that fail to line up.
		const band = (
			<path
				className="fast-flip-image-wheel__band"
				d={ringPath(ring.innerRadius, ring.outerRadius)}
			/>
		);

		const ringSlices = ring.entries.map((entry, index) => {
			const centerAngle = -Math.PI / 2 + index * step;
			const thumbX = midRadius * Math.cos(centerAngle);
			const thumbY = midRadius * Math.sin(centerAngle);

			return (
				<g
					className={[
						"fast-flip-image-wheel__slice",
						{ "fast-flip-image-wheel__slice--current": entry.active },
						entry.className,
					]}
					role="option"
					aria-selected={entry.active}
					aria-label={entry.label}
					onMouseEnter={() => hover(entry)}
					onMouseLeave={() => hover(undefined)}
				>
					<path
						className="fast-flip-image-wheel__slice-bg"
						d={slicePath(
							ring.innerRadius,
							ring.outerRadius,
							centerAngle - step / 2,
							centerAngle + step / 2,
						)}
					/>
					<foreignObject
						x={thumbX - thumbnailSize / 2}
						y={thumbY - thumbnailSize / 2}
						width={thumbnailSize}
						height={thumbnailSize}
					>
						{thumbnail(entry)}
					</foreignObject>
				</g>
			);
		});

		return [band, ...ringSlices];
	});

	wheel.appendChild(
		// biome-ignore lint/a11y/noSvgWithoutTitle: not needed
		<svg
			className="fast-flip-image-wheel__ring"
			width={outerRadius * 2}
			height={outerRadius * 2}
			viewBox={`${-outerRadius} ${-outerRadius} ${outerRadius * 2} ${outerRadius * 2}`}
			style={{ left: cx - outerRadius, top: cy - outerRadius }}
		>
			{slices}
		</svg>,
	);

	if (caption) {
		wheel.appendChild(caption);
	}
}
