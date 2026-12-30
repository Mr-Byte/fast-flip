import type { JSX } from "jsx-dom";
import { THUMBNAIL_SIZE } from "@/tokens/capabilities/_components/imageWheel/geometry";
import type {
	Point,
	WheelEntry,
} from "@/tokens/capabilities/_components/imageWheel/types";

import VideoHelper = foundry.helpers.media.VideoHelper;

export const HOVERED_ITEM_CLASS = "fast-flip-image-wheel__item--hovered";

function escapeCssUrl(url: string): string {
	return url.replaceAll("\\", "\\\\").replaceAll('"', '\\"');
}

function createIconThumbnail(
	icon: string | undefined,
	iconColor: string | undefined,
): JSX.Element {
	return (
		<div
			className="fast-flip-image-wheel__thumb fast-flip-image-wheel__thumb--icon"
			style={iconColor ? { color: iconColor } : undefined}
		>
			<i className={icon ?? "fa-solid fa-question"} />
		</div>
	);
}

function createMutedVideoThumbnail(src: string): JSX.Element {
	return (
		<video
			className="fast-flip-image-wheel__thumb"
			muted
			ref={(video) => {
				video.muted = true;
				video.defaultMuted = true;
				video.autoplay = true;
				video.loop = true;
				video.playsInline = true;
				video.src = src;
			}}
		/>
	);
}

function createImageThumbnail(src: string): JSX.Element {
	return (
		<div
			className="fast-flip-image-wheel__thumb"
			style={{ backgroundImage: `url("${escapeCssUrl(src)}")` }}
		/>
	);
}

function createThumbnail(entry: WheelEntry): JSX.Element {
	if (!entry.image) {
		return createIconThumbnail(entry.icon, entry.iconColor);
	}

	if (VideoHelper.hasVideoExtension(entry.image)) {
		return createMutedVideoThumbnail(entry.image);
	}

	return createImageThumbnail(entry.image);
}

function createHoverOverlay(icon: string | undefined): JSX.Element | null {
	if (!icon) {
		return null;
	}

	return (
		<span className="fast-flip-image-wheel__hover-overlay">
			<i className={icon} />
		</span>
	);
}

function createCornerBadge(icon: string | undefined): JSX.Element | null {
	if (!icon) {
		return null;
	}

	return (
		<span className="fast-flip-image-wheel__badge">
			<i className={icon} />
		</span>
	);
}

export function createWheelItem(entry: WheelEntry, origin: Point): JSX.Element {
	return (
		<div
			className={[
				"fast-flip-image-wheel__item",
				{ "fast-flip-image-wheel__slice--current": entry.active },
				entry.className,
			]}
			role="option"
			tabIndex={-1}
			aria-selected={entry.active}
			aria-label={entry.label}
			style={{
				left: origin.x,
				top: origin.y,
				width: THUMBNAIL_SIZE,
				height: THUMBNAIL_SIZE,
			}}
		>
			{createThumbnail(entry)}
			{createHoverOverlay(entry.hoverOverlayIcon)}
			{createCornerBadge(entry.badgeIcon)}
		</div>
	);
}
