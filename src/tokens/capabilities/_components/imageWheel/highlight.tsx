import type { HighlightController } from "@/tokens/capabilities/_components/imageWheel/types";

const HIGHLIGHT_VISIBLE_CLASS = "fast-flip-image-wheel__highlight--visible";

export function createHighlight(): HighlightController {
	const halo = <path className="fast-flip-image-wheel__highlight-halo" />;
	const shape = <path className="fast-flip-image-wheel__highlight-shape" />;
	const element = (
		<g className="fast-flip-image-wheel__highlight">
			{halo}
			{shape}
		</g>
	);

	let activeClassName: string | undefined;

	const clearModifier = () => {
		if (!activeClassName) {
			return;
		}

		element.classList.remove(activeClassName);
		activeClassName = undefined;
	};

	const clear = () => {
		clearModifier();
		element.classList.remove(HIGHLIGHT_VISIBLE_CLASS);
	};

	const show = (pathData: string, className?: string) => {
		clearModifier();
		halo.setAttribute("d", pathData);
		shape.setAttribute("d", pathData);
		element.classList.add(HIGHLIGHT_VISIBLE_CLASS);

		if (!className) {
			return;
		}

		element.classList.add(className);
		activeClassName = className;
	};

	return { element, show, clear };
}
