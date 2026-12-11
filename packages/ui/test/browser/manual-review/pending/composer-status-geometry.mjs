// 此函数交给 Playwright 在页面上下文中执行，不能引用外部变量。
export function measureStatusIsland(row) {
  const probe = document.createElement("span");
  probe.style.cssText =
    "background:var(--color-input);border:0.5px solid var(--color-input-border);";
  probe.className = "shadow-(--shadow-composer-soft)";
  row.append(probe);
  const probeStyle = getComputedStyle(probe);
  const expected = {
    background: probeStyle.backgroundColor,
    borderColor: probeStyle.borderTopColor,
    shadow: probeStyle.boxShadow,
  };
  probe.remove();
  const island = row.querySelector("[data-status-island-surface]");
  const shared = getComputedStyle(island);
  const rect = row.getBoundingClientRect();
  return {
    island: {
      border: shared.borderTopWidth,
      background: shared.backgroundColor,
      borderColor: shared.borderTopColor,
      shadow: shared.boxShadow,
    },
    expected,
    row: {
      left: rect.left,
      right: rect.right,
      width: rect.width,
      scrollWidth: row.scrollWidth,
    },
    items: [...row.querySelectorAll("[data-status-capsule]")].map((el) => {
      const box = el.getBoundingClientRect(),
        css = getComputedStyle(el),
        title = el.children[1],
        info = el.querySelector("[data-status-capsule-secondary]");
      const icon = el.children[0].querySelector("svg");
      const iconBox = icon?.getBoundingClientRect();
      return {
        id: el.dataset.statusCapsule,
        left: box.left,
        right: box.right,
        top: box.top,
        height: box.height,
        paddingLeft: css.paddingLeft,
        paddingRight: css.paddingRight,
        gap: css.columnGap,
        border: css.borderTopWidth,
        background: css.backgroundColor,
        borderColor: css.borderTopColor,
        shadow: css.boxShadow,
        titleFont: getComputedStyle(title).fontSize,
        titleWidth: title.getBoundingClientRect().width,
        secondary: info
          ? {
              left: info.getBoundingClientRect().left,
              right: info.getBoundingClientRect().right,
              font: getComputedStyle(info).fontSize,
              width: info.clientWidth,
              scrollWidth: info.scrollWidth,
            }
          : null,
        icon: iconBox ? { width: iconBox.width, height: iconBox.height } : null,
      };
    }),
  };
}
