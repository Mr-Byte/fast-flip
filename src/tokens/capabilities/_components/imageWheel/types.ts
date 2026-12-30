import type { JSX } from "jsx-dom";

export type WheelEntry = {
	image?: string;
	icon?: string;
	iconColor?: string;
	badgeIcon?: string;
	label?: string;
	sublabel?: string;
	hoverActionLabel?: string;
	hoverOverlayIcon?: string;
	highlightClassName?: string;
	active: boolean;
	className?: string;
};

export type Point = {
	x: number;
	y: number;
};

export type ImageWheelProps<T extends WheelEntry> = {
	entries: T[];
	cx: number;
	cy: number;
	tokenRadius: number;
	cursor?: Point | undefined;
	onHover: (entry: T | undefined) => void;
};

export type RingBand = {
	innerRadius: number;
	outerRadius: number;
	capacity: number;
};

export type RingLayout<T> = {
	entries: T[];
	innerRadius: number;
	outerRadius: number;
};

export type SliceGeometry = {
	pathData: string;
	thumbnailOrigin: Point;
};

export type WheelSlice<T extends WheelEntry> = {
	entry: T;
	pathData: string;
	item: JSX.Element;
};

export type WheelRing<T extends WheelEntry> = {
	innerRadius: number;
	outerRadius: number;
	slices: WheelSlice<T>[];
};

export type BuiltRing<T extends WheelEntry> = {
	wheelRing: WheelRing<T>;
	band: JSX.Element;
	backgrounds: JSX.Element[];
	items: JSX.Element[];
};

export type HighlightController = {
	element: JSX.Element;
	show: (pathData: string, className?: string) => void;
	clear: () => void;
};

export type CaptionController = {
	element: JSX.Element;
	show: (entry: WheelEntry) => void;
	clear: () => void;
};
