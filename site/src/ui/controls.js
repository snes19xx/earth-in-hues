// A row of text toggles. groups: [[key, {value: label | {label, disabled, title}}], ...]
export function controls(el, groups, state, onChange) {
  const draw = () => {
    el.replaceChildren(
      ...groups.map(([key, options]) => {
        const span = document.createElement("span");
        for (const [value, option] of Object.entries(options)) {
          const { label, disabled, title } = typeof option === "string" ? { label: option } : option;
          const button = document.createElement("button");
          button.textContent = label;
          button.disabled = Boolean(disabled);
          if (title) button.title = title;
          if (String(state[key]) === value) button.className = "on";
          button.onclick = () => {
            state[key] = typeof state[key] === "number" ? Number(value) : value;
            draw();
            onChange(key);
          };
          span.append(button);
        }
        return span;
      }),
    );
  };
  draw();
}
