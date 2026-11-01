let nextId = 0;

function element(properties) {
	return Object.assign(document.createElement("div"), properties);
}

function highlight(div, selected) {
	if (!div) return;
	div.classList.toggle("autocomp-sel", selected);
	div.ariaSelected = selected;
}

export function autocomp(el, options = {}) {
	const opt = { debounce: 100, autoSelect: true, ...options };
	const id = `autocomp-${++nextId}`;
	let box, cur, items = [], val, req, version = 0;

	// Disable browser autocomplete and expose the input as a combobox.
	Object.assign(el, { autocomplete: "off", role: "combobox", ariaAutoComplete: "list", ariaHasPopup: "listbox", ariaExpanded: false });
	["input", "keydown", "blur", "compositionstart", "compositionend"].forEach(k => el.addEventListener(k, handleEvent));

	function handleEvent(e) {
		if (e.isComposing || e.keyCode === 229) return;
		if (e.type === "blur" || e.type === "compositionstart") return destroy();

		if (e.type === "keydown") {
			if (e.key === "Escape") {
				if (box) e.preventDefault();
				return destroy();
			}
			if (e.key === "Enter" || e.key === "Tab") {
				if (box) {
					if (e.key === "Enter" && cur >= 0) e.preventDefault();
					select(cur);
				}
				return;
			}
			if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
			e.preventDefault();
			if (box) return navigate(e.key === "ArrowUp" ? -1 : 1);
		}

		const newVal = el.value;
		if (newVal && newVal === val && box) return;
		val = newVal;
		if (!val) return destroy();
		// Keep the current list visible while the next query is pending.
		clearTimeout(req);
		version++;
		req = setTimeout(query, opt.debounce);
	}

	async function query() {
		const curVer = version;
		const results = await opt.onQuery(val);
		// Ignore responses for an older/slower query or a dismissed dropdown.
		if (curVer !== version) return;
		if (!results.length) return destroy();
		items = results;
		if (!box || cur >= items.length) cur = opt.autoSelect ? 0 : -1;

		if (!box) {
			box = element({ id, className: "autocomp", role: "listbox", ariaLabel: "Suggestions", popover: "auto",
				style: "position:fixed;inset:auto;margin:0;padding:0;box-sizing:border-box;overflow:auto" });
			el.after(box);

			// Invalidate queries and clear ARIA state.
			box.addEventListener("beforetoggle", e => {
				if (e.newState === "closed" && e.target === box) destroy();
			});
			box.showPopover({ source: el });

			position();
			window.addEventListener("scroll", position, true);
			window.addEventListener("resize", position);
			el.setAttribute("aria-controls", id);
			el.ariaExpanded = true;
		}

		el.removeAttribute("aria-activedescendant");
		box.replaceChildren();

		items.forEach((item, idx) => {
			const div = element({ className: "autocomp-item", id: `${id}-${idx}`, role: "option" });
			highlight(div, idx === cur);
			opt.onRender ? div.appendChild(opt.onRender(item)) : div.innerText = item;
			div.addEventListener("mousedown", e => e.preventDefault());
			div.addEventListener("click", () => select(idx));
			box.appendChild(div);
		});
		if (cur >= 0) el.setAttribute("aria-activedescendant", box.children[cur].id);
	}

	function position() {
		const r = el.getBoundingClientRect(), below = window.innerHeight - r.bottom;
		const above = below < 200 && r.top > below;

		Object.assign(box.style, {
			width: `${Math.min(r.width, window.innerWidth)}px`,
			left: `${Math.max(0, Math.min(r.left, window.innerWidth - r.width))}px`,
			top: above ? "auto" : `${r.bottom}px`,
			bottom: above ? `${window.innerHeight - r.top}px` : "auto",
			maxHeight: `${Math.max(0, above ? r.top : below)}px`
		});
	}

	function navigate(direction) {
		highlight(box.children[cur], false);

		// Wrap around.
		cur = cur < 0 ? (direction > 0 ? 0 : items.length - 1) : (cur + direction + items.length) % items.length;
		const next = box.children[cur];
		highlight(next, true);
		el.setAttribute("aria-activedescendant", next.id);

		next.scrollIntoView({ block: "nearest" });
	}

	function select(idx) {
		if (idx >= 0 && idx < items.length) {
			el.value = val = opt.onSelect?.(items[idx], items) ?? items[idx];
		}
		destroy();
	}

	function destroy() {
		clearTimeout(req);
		version++;

		window.removeEventListener("scroll", position, true);
		window.removeEventListener("resize", position);

		el.ariaExpanded = false;
		["aria-controls", "aria-activedescendant"].forEach(name => el.removeAttribute(name));
		items = [];
		const old = box;
		box = null;
		old?.remove();
	}
}

export default autocomp;
