import renderFactoryProvider from "./render_factory";
import * as utils from "../../../utils/utils";
import * as domHelpers from "../utils/dom_helpers";
import isLegacyRender from "./is_legacy_smart_render";

var layerFactory = function(gantt){

	var renderFactory = renderFactoryProvider(gantt);
	return {
	createGroup: function (getContainer, relativeRoot, defaultFilters, initLayer) {

		var renderGroup = {
			tempCollection: [],
			renderers: {},
			container: getContainer,
			filters: [],
			getLayers: function () {
				this._add();// add pending layers

				var res = [];
				for (var i in this.renderers) {
					res.push(this.renderers[i]);
				}
				return res;
			},
			getLayer: function (id) {
				return this.renderers[id];
			},
			_add: function (layer) {
				if (layer) {
					layer.id = layer.id || utils.uid();
					this.tempCollection.push(layer);
				}

				const container = this.container();
				const pending = this.tempCollection;
				for (let i = 0; i < pending.length; i++) {
					layer = pending[i];
					// GS-2803: in case of Salesforce domHelpers.isChildOf check with document.body doesn't work
					// instead we check it with isConnected property
					if (!this.container() && !(layer && layer.container && layer.container.isConnected)) continue;

					let node = layer.container,
						id = layer.id,
						topmost = layer.topmost;
					if (!node.parentNode) {
						//insert on top or below the tasks
						if (topmost) {
							container.appendChild(node);
						} else {
							let rel = relativeRoot ? relativeRoot() : container.firstChild;
							// GS-1274: if we don't add the second check, Gantt stops working if
							// we add the task layer without the timeline and switch to a layout with the timeline
							if (rel && rel.parentNode == container)
								container.insertBefore(node, rel);
							else
								container.appendChild(node);
						}
					}
					this.renderers[id] = renderFactory.getRenderer(
						id,
						layer,
						node
					);

					if (initLayer) {
						initLayer(layer, gantt);
					}

					this.tempCollection.splice(i, 1);
					i--;
				}
			},
			addLayer: function (config) {
				if(config){
					if(typeof config == "function"){
						config = {renderer: config};
					}

					if(config.filter === undefined){
						config.filter = mergeFilters(defaultFilters || []);
					}else if(config.filter instanceof Array){
						config.filter.push(defaultFilters);
						config.filter = mergeFilters(config.filter);
					}

					if(!config.container){
						config.container = document.createElement("div");
					}
					var self = this;
					config.requestUpdate = function(){
						if(gantt.config.smart_rendering && !isLegacyRender(gantt)){
							if(self.renderers[config.id]){
								self.onUpdateRequest(self.renderers[config.id]);
							}
						}
						
					};
				}

				this._add(config);
				return (config ? config.id : undefined);
			},
			// Only addTaskLayer and addLinkLayer call this: a view adds its own layers before it is sized,
			// and the full render after that draws them.
			renderAddedLayer: function(id){
				var renderer = this.renderers[id];
				if(!renderer || !this._isRendered(renderer)){
					return;
				}
				try{
					this.onRenderRequest(renderer);
				}catch(e){
					// the caller gets no id to remove a layer that failed to draw
					this.removeLayer(id);
					throw e;
				}
			},
			// A layer gets its node cache from a full render, so a view has been rendered once another layer of
			// the same view has one. A hidden view, or a timeline without scales yet, waits for the next one.
			_isRendered: function(newLayer){
				var view = newLayer.get_view();
				if (!view || (view.isVisible && !view.isVisible()) || (view.hasScales && !view.hasScales())) {
					return false;
				}
				for (var i in this.renderers) {
					var renderer = this.renderers[i];
					if (renderer !== newLayer && renderer.rendered && renderer.get_view() === view) {
						return true;
					}
				}
				return false;
			},
			onUpdateRequest: function(layer){

			},
			onRenderRequest: function(layer){

			},

			eachLayer: function(code){
				for (var i in this.renderers) {
					code(this.renderers[i]);
				}
			},
			removeLayer: function (id) {
				if(!this.renderers[id])
					return;
				this.renderers[id].destructor();
				delete this.renderers[id];
			},
			clear: function () {
				for (var i in this.renderers) {
					this.renderers[i].destructor();
				}
				this.renderers = {};
			}//,
			//prepareConfig: prepareConfig
		};

		gantt.attachEvent("onDestroy", function(){
			renderGroup.clear();
			renderGroup = null;
		});

		return renderGroup;
	}
};};


function mergeFilters(filter_methods){
	if(!(filter_methods instanceof Array)){
		filter_methods = Array.prototype.slice.call(arguments, 0);
	}

	return function(obj){
		var res = true;
		for(var i = 0, len = filter_methods.length; i < len; i++){
			var filter_method = filter_methods[i];
			if(filter_method){
				res = res && (filter_method(obj.id, obj) !== false);
			}
		}

		return res;
	};
}


export default layerFactory;
