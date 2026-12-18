import domEventsScope from "../../core/ui/utils/dom_event_scope";
import * as domHelpers from "../../core/ui/utils/dom_helpers";
import * as helpers from "../../utils/helpers";
import { Tooltip } from "./tooltip";

interface ITrackerTarget {
	selector: string;
	onmouseenter: (event: MouseEvent, node: HTMLElement) => void;
	onmousemove: (event: MouseEvent, node: HTMLElement) => void;
	onmouseleave: (event: MouseEvent, node: HTMLElement) => void;
	global: boolean;
}

interface ITooltipConfig {
	selector: string;
	html: (event: MouseEvent, node: HTMLElement) => string;
	global: boolean;
}

interface TooltipTarget {
	node: HTMLElement;
	config: ITooltipConfig;
	identity?: { attribute: string; id: string; view: Element };
}

interface TrackerListeners {
	root: HTMLElement;
	tooltip: HTMLElement;
	move: (event: MouseEvent) => void;
	leave: (event: MouseEvent) => void;
}

export class TooltipManager{
	tooltip: Tooltip;
	protected _domEvents: any;
	private _listeners = new Map<string, TrackerListeners>();
	private _gantt: any;
	private delayShow: ReturnType<typeof helpers.delay<(event: MouseEvent, html: string, target: TooltipTarget) => void>>;
	private delayHide: ReturnType<typeof helpers.delay<() => void>>;
	private _hideOnLeave = false;
	private _pointer?: Pick<MouseEvent, "clientX" | "clientY">;
	private _shownTarget?: { event: MouseEvent; target: TooltipTarget };

	constructor(gantt: any) {
		this.tooltip = new Tooltip(gantt);
		this._gantt = gantt;
		this._domEvents = domEventsScope();
		this._initDelayedFunctions();
		this._initEscDismiss();
	}

	private _initEscDismiss(): void {
		this._domEvents.attach(document, "keydown", (event: KeyboardEvent) => {
			if(event.keyCode === 27 || event.key === "Escape"){
				this.delayShow.$cancelTimeout();
				this.tooltip.hide();
			}
		});
	}

	destructor(): void{
		this.delayShow.$cancelTimeout();
		this.delayHide.$cancelTimeout();
		this.tooltip.hide();
		this._domEvents.detachAll();
		this._listeners.clear();
	}
	hideTooltip(): void{
		this._hideOnLeave = false;
		this.delayHide();
	}

	/** @internal */
	handleScroll(vertical: boolean): void {
		const shown = this._shownTarget;
		const pointer = this._pointer;
		if (!vertical && shown && pointer && this.tooltip.isShowingFor(shown.event)) {
			const { config, node: previous } = shown.target;
			const root = config.global ? document.body : (this._gantt.$root as HTMLElement);
			const documentRoot = root.getRootNode() as Document | ShadowRoot;
			const { clientX, clientY } = pointer;
			// Scroll can move or replace elements without dispatching a mousemove.
			let node = documentRoot.elementFromPoint(clientX, clientY);
			const tooltip = this.tooltip.getNode();
			if (tooltip.contains(node)) {
				node = documentRoot.elementsFromPoint(clientX, clientY)
					.find(element => !tooltip.contains(element));
			}
			const match = node && root.contains(node) && node.closest(config.selector);
			if (match && this._isSameTarget(previous, match, shown.target)) {
				return;
			}
		}
		this.hideTooltip();
	}

	private _isSameTarget(previous: Element, current: Element, target: TooltipTarget): boolean {
		const identity = target.identity;
		if (identity) {
			return current.getAttribute(identity.attribute) === identity.id &&
				current.closest(".gantt_grid_data, .gantt_data_area") === identity.view;
		}
		return previous === current;
	}

	attach(config: ITrackerTarget): void {
		let root = document.body;
		const gantt = this._gantt;
		if(!config.global){
			root = gantt.$root;
		}

		const tooltip = this.tooltip.getNode();
		let watchableTarget: HTMLElement | null = null;
		const leaveTarget = (event: MouseEvent) => {
			const target = watchableTarget;
			watchableTarget = null;
			if (target) {
				config.onmouseleave(event, target);
			}
		};
		const leave = (event: MouseEvent) => {
			// The popup is attached to the body and can be outside the tracking root.
			if (watchableTarget &&
				!domHelpers.isChildOf(event.relatedTarget, root) &&
				!domHelpers.isChildOf(event.relatedTarget, tooltip)) {
				leaveTarget(event);
			}
		};
		const move = (event: MouseEvent) => {
			const eventTarget = domHelpers.getTargetNode(event);
			const targetNode = domHelpers.closest(eventTarget, config.selector);
			if(domHelpers.isChildOf(eventTarget, tooltip)){
				return;
			}

			if (targetNode && targetNode === watchableTarget) {
				config.onmousemove(event, targetNode);
				return;
			}

			if (watchableTarget) {
				leaveTarget(event);
			}
			if (targetNode) {
				watchableTarget = targetNode;
				config.onmouseenter(event, targetNode);
			}
		};

		this.detach(config.selector);
		this._domEvents.attach(root, "mousemove", move);
		this._domEvents.attach(root, "mouseleave", leave);
		this._domEvents.attach(tooltip, "mouseleave", leave);
		this._listeners.set(config.selector, { root, tooltip, move, leave });
	}

	detach(selector: string): void {
		const listeners = this._listeners.get(selector);
		if(listeners){
			const { root, tooltip, move, leave } = listeners;
			this._domEvents.detach(root, "mousemove", move);
			this._domEvents.detach(root, "mouseleave", leave);
			this._domEvents.detach(tooltip, "mouseleave", leave);
			this._listeners.delete(selector);
		}
	}

	tooltipFor(config: ITooltipConfig): void {
		const cloneDomEvent = (event: MouseEvent) => {
			let clone = event;
			// making events survive timeout in ie
			// tslint:disable-next-line no-string-literal
			if(document["createEventObject"] && !document.createEvent){
				// tslint:disable-next-line no-string-literal
				clone = document["createEventObject"](event);
			}
			return clone;
		};
		const show = (event: MouseEvent, node: HTMLElement): boolean => {
			this._pointer = event;
			const html = config.html(event, node);
			if (html) {
				this.delayShow(cloneDomEvent(event), html, { node, config });
			}
			return !!html;
		};
		const leave = (event: MouseEvent) => {
			this._pointer = event;
			this.delayShow.$cancelTimeout();
			if (!this.delayHide.$pending) {
				this._hideOnLeave = true;
				this.delayHide();
			}
		};
		this._initDelayedFunctions();
		this.attach({
			selector: config.selector,
			global: config.global,
			onmouseenter: show,
			onmousemove:(event: MouseEvent, node: HTMLElement) => {
				if(!show(event, node)){
					leave(event);
				}
			},
			onmouseleave: leave
		});
	}

	private _initDelayedFunctions(){
		const gantt = this._gantt;
		// reset delayed functions in order to apply current values of tooltip_timeout
		if(this.delayShow){
			this.delayShow.$cancelTimeout();
		}
		if(this.delayHide){
			this.delayHide.$cancelTimeout();
		}
		this.tooltip.hide();

		this.delayShow = helpers.delay((event: MouseEvent, html: string, target: TooltipTarget) => {
			if(gantt.callEvent("onBeforeTooltip", [event]) === false) {
				this.tooltip.hide();
			} else {
				// A replacement tooltip can supersede the pending hide once it is ready.
				if (this._hideOnLeave && this.delayHide.$pending) {
					this.delayHide.$cancelTimeout();
				}
				this.tooltip.setContent(html);
				this.tooltip.show(event);
				const view = target.node.closest(".gantt_grid_data, .gantt_data_area");
				if (view) {
					const { task_attribute, link_attribute } = gantt.config;
					for (const attribute of [task_attribute, link_attribute]) {
						const id = target.node.getAttribute(attribute);
						if (id !== null) {
							target.identity = { attribute, id, view };
							break;
						}
					}
				}
				this._shownTarget = { event, target };
			}
		}, gantt.config.tooltip_timeout || 1);

		this.delayHide = helpers.delay(() => {
			if (!this._hideOnLeave) {
				this.delayShow.$cancelTimeout();
			}
			this._shownTarget = undefined;
			this.tooltip.hide();
		}, gantt.config.tooltip_hide_timeout || 1);
	}

}