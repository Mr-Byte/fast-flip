export type VisageMode = "identity" | "overlay";

export type VisageScope = "local" | "global";

export type VisageEffectType = "visual" | "audio" | "macro" | "tmfx";

export type VisageEffect = {
	type?: VisageEffectType;
	disabled?: boolean;
	tint?: string | null;
};

export type VisageLight = {
	active?: boolean | null;
	dim?: number | null;
	bright?: number | null;
	color?: string | null;
	animation?: {
		type?: string | null;
	} | null;
};

export type VisageRing = {
	enabled?: boolean | null;
	colors?: {
		ring?: string | null;
		background?: string | null;
	} | null;
};

export type VisageChanges = {
	name?: string | null;
	width?: number | null;
	height?: number | null;
	depth?: number | null;
	alpha?: number | null;
	scale?: number | null;
	mirrorX?: boolean | null;
	mirrorY?: boolean | null;
	lockRotation?: boolean | null;
	disposition?: number | null;
	portrait?: string | null;
	texture?: { src?: string | null } | null;
	light?: VisageLight | null;
	ring?: VisageRing | null;
	effects?: VisageEffect[] | null;
	[key: string]: unknown;
};

export type VisageEntry = {
	id: string;
	label: string;
	mode?: VisageMode;
	tags?: string[];
	changes?: VisageChanges;
	type: VisageScope;
	deleted?: boolean;
};

type TokenRef = foundry.canvas.placeables.Token | string;

export type VisageApi = {
	apply(
		token: TokenRef,
		visageId: string,
		options?: { switchIdentity?: boolean; clearStack?: boolean },
	): Promise<boolean>;
	remove(token: TokenRef, visageId: string): Promise<boolean>;
	revert(token: TokenRef): Promise<boolean | undefined>;
	isActive(token: TokenRef, visageId: string): boolean;
	getAvailable(token: TokenRef): VisageEntry[];
	Data?: {
		getRepresentativeImage?(changes: VisageChanges | undefined): string;
	};
};
