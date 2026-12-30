import type {
	CaptionController,
	WheelEntry,
} from "@/tokens/capabilities/_components/imageWheel/types";

const CAPTION_CLASS = "fast-flip-image-wheel__caption";
const CAPTION_VISIBLE_CLASS = "fast-flip-image-wheel__caption--visible";

export function hasCaptionText(entry: WheelEntry): boolean {
	return Boolean(entry.hoverActionLabel || entry.label || entry.sublabel);
}

export function createCaption(centerX: number, top: number): CaptionController {
	const action = <span className="fast-flip-image-wheel__caption-action" />;
	const label = <span className="fast-flip-image-wheel__caption-label" />;
	const sublabel = <span className="fast-flip-image-wheel__caption-sublabel" />;
	const element = (
		<div className={CAPTION_CLASS} style={{ left: centerX, top }}>
			{action}
			{label}
			{sublabel}
		</div>
	);

	const clear = () => {
		element.setAttribute("class", CAPTION_CLASS);
		action.textContent = "";
		label.textContent = "";
		sublabel.textContent = "";
	};

	const show = (entry: WheelEntry) => {
		if (!hasCaptionText(entry)) {
			clear();
			return;
		}

		const classNames = [CAPTION_CLASS, CAPTION_VISIBLE_CLASS, entry.className]
			.filter(Boolean)
			.join(" ");
		element.setAttribute("class", classNames);
		action.textContent = entry.hoverActionLabel ?? "";
		label.textContent = entry.label ?? "";
		sublabel.textContent = entry.sublabel ?? "";
	};

	return { element, show, clear };
}
