import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { t } from "@/lib/i18n/store";
import type { CharacterMacro, CharacterMacroCategory } from "@/lib/vers/types";
import { TableIcon } from "./Ornaments";

interface AddControlProps {
  character: string;
  creatingSection: boolean;
  onCloseMenus: () => void;
  createButton: ReactNode;
  sectionControl: ReactNode;
}

function AddControl({
  character,
  creatingSection,
  onCloseMenus,
  createButton,
  sectionControl,
}: AddControlProps) {
  const box = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const label = t("Nuova macro o sezione");

  useLayoutEffect(() => {
    if (!open) return;
    const button = trigger.current;
    const wrapper = box.current;
    const list = wrapper?.querySelector<HTMLElement>(".v-add-list");
    if (!button || !wrapper || !list) return;
    const position = () => {
      const bounds = button.getBoundingClientRect();
      list.style.top = `${bounds.top - 9}px`;
      list.style.left = `${Math.max(8, Math.min(window.innerWidth - list.offsetWidth - 8, bounds.right - list.offsetWidth + 8))}px`;
    };
    position();
    list.querySelector("button")?.focus({ preventScroll: true });
    const outside = (e: Event) => {
      if (e.target instanceof Node && !wrapper.contains(e.target))
        setOpen(false);
    };
    const close = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      button.focus({ preventScroll: true });
    };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", close, true);
    window.addEventListener("scroll", position, true);
    window.addEventListener("resize", position);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", close, true);
      window.removeEventListener("scroll", position, true);
      window.removeEventListener("resize", position);
    };
  }, [open]);

  return (
    <div ref={box} className="v-make">
      <button
        type="button"
        ref={trigger}
        className="v-plus"
        aria-expanded={open}
        aria-label={`${label} · ${character}`}
        title={label}
        onClick={() => {
          onCloseMenus();
          setOpen(!open);
        }}
      >
        <TableIcon name="plus" />
      </button>
      {open && !creatingSection && (
        <div
          className="v-add-list"
          role="group"
          aria-label={label}
          onClick={(event) => {
            if ((event.target as Element).closest("button")) setOpen(false);
          }}
        >
          {createButton}
          {sectionControl}
        </div>
      )}
      {creatingSection && sectionControl}
    </div>
  );
}

interface MacroTrayProps extends AddControlProps {
  uncategorized: CharacterMacro[];
  sections: { category: CharacterMacroCategory; macros: CharacterMacro[] }[];
  expanded: string[];
  editing: boolean;
  dragType: string;
  toggleCategory: (id: string) => void;
  renderHeading: (
    category: CharacterMacroCategory,
    index: number,
    count: number,
    tab: { current: boolean; select: () => void },
  ) => ReactNode;
  renderMacro: (macro: CharacterMacro) => ReactNode;
  reveal: { categoryId: string | null; name?: string } | null;
}

const UNASSIGNED = "_none";

export function MacroTray({
  uncategorized,
  sections,
  expanded,
  editing,
  dragType,
  toggleCategory,
  renderHeading,
  renderMacro,
  reveal,
  ...add
}: MacroTrayProps) {
  const rail = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const [selection, setSelection] = useState<{
    id: string | null;
    reveal: MacroTrayProps["reveal"];
    fromScroll?: boolean;
  }>({ id: null, reveal });
  const lastRequest = useRef<typeof selection | MacroTrayProps["reveal"]>(null);
  const groups = sections.map(({ category, macros }, index) => ({
    id: category.id,
    name: category.name,
    category,
    index,
    macros,
    open: expanded.includes(category.id),
  }));
  const items = uncategorized.length
    ? [
        {
          id: UNASSIGNED,
          name: t("Senza sezione"),
          category: null,
          index: -1,
          macros: uncategorized,
          open: true,
        },
        ...groups,
      ]
    : groups;
  // A newly saved item can be visible without firing a scroll event, including
  // when the first unassigned macro appears at the top of the list.
  const saved = reveal !== selection.reveal ? reveal : null;
  const selected = saved ? (saved.categoryId ?? UNASSIGNED) : selection.id;
  const active =
    items.find((group) => group.id === selected && group.open) ??
    items.find((group) => group.open);

  function jump(id: string) {
    setSelection({ id, reveal });
  }

  // The token inspector shares expansion state. Wait for the real group to be
  // mounted before moving the two-row viewport. Don't scroll on remote refresh.
  useLayoutEffect(() => {
    const pane = track.current;
    const request = saved ?? selection;
    if (!pane || !selected || lastRequest.current === request) return;
    if (!saved && selection.fromScroll) return;
    const group = Array.from(pane.children).find(
      (child) => child.getAttribute("data-group") === selected,
    );
    if (!(group instanceof HTMLElement)) return;
    const macro =
      saved?.name &&
      Array.from(group.querySelectorAll<HTMLElement>("[data-macro-name]")).find(
        (button) => button.dataset.macroName === saved.name,
      );
    if (saved?.name && !macro) return;
    lastRequest.current = request;
    pane.scrollTop = macro
      ? Math.max(
          group.offsetTop,
          Math.round(
            macro.getBoundingClientRect().bottom -
              pane.getBoundingClientRect().bottom +
              pane.scrollTop,
          ),
        )
      : group.offsetTop;
  });

  useLayoutEffect(() => {
    const element = rail.current;
    const current = element?.querySelector<HTMLElement>(".current");
    if (!element || !current) return;
    // Sharing the row with another character can narrow an already open tray.
    const revealSection = () => {
      const viewport = element.getBoundingClientRect();
      const bounds = current.getBoundingClientRect();
      if (bounds.left < viewport.left || bounds.right > viewport.right) {
        element.scrollLeft +=
          bounds.left - viewport.left - Math.max(0, (viewport.width - bounds.width) / 2);
      }
    };
    revealSection();
    const observer = new ResizeObserver(revealSection);
    observer.observe(element);
    return () => observer.disconnect();
  }, [active?.id]);

  useEffect(() => {
    const element = rail.current;
    if (!element) return;
    const scrollSections = (event: WheelEvent) => {
      if (
        element.scrollWidth <= element.clientWidth ||
        Math.abs(event.deltaX) >= Math.abs(event.deltaY) ||
        event.ctrlKey
      )
        return;
      event.preventDefault();
      element.scrollLeft += event.deltaY;
    };
    element.addEventListener("wheel", scrollSections, { passive: false });
    return () => element.removeEventListener("wheel", scrollSections);
  }, []);

  const empty = <div className="v-empty v-first-macro">{add.createButton}</div>;
  return (
    <>
      <div className="v-categories" ref={rail}>
        {items.map((group) => (
          <div
            key={group.id}
            data-section={group.id}
            className={`v-section-link ${active?.id === group.id ? "current" : ""}`}
            onDragEnter={(event) => {
              if (editing || !event.dataTransfer.types.includes(dragType))
                return;
              if (!group.open) toggleCategory(group.id);
              jump(group.id);
            }}
          >
            {group.category ? (
              renderHeading(group.category, group.index, group.macros.length, {
                current: active?.id === group.id,
                select: () => {
                  if (!group.open || active?.id === group.id)
                    toggleCategory(group.id);
                  if (!group.open || active?.id !== group.id) jump(group.id);
                },
              })
            ) : (
              <button
                className="v-free"
                aria-current={active?.id === group.id}
                onClick={() => jump(group.id)}
                type="button"
                title={group.name}
              >
                {group.name}
              </button>
            )}
          </div>
        ))}
      </div>
      <AddControl {...add} />
      <div
        className="v-tray-rows"
        ref={track}
        onScroll={(event) => {
          const pane = event.currentTarget;
          const middle = pane.scrollTop + pane.clientHeight / 2;
          const group = Array.from(pane.children).find(
            (child) =>
              child instanceof HTMLElement &&
              child.offsetTop + child.offsetHeight > middle,
          );
          if (group instanceof HTMLElement && group.dataset.group) {
            const id = group.dataset.group;
            setSelection((current) =>
              current.id === id && current.reveal === reveal
                ? current
                : { id, reveal, fromScroll: true },
            );
          }
        }}
      >
        {items.map(
          (group) =>
            group.open && (
              <div
                key={group.id}
                className="macro-dock-list v-cells"
                data-group={group.id}
                role="group"
                aria-label={group.name}
              >
                {group.macros.length ? group.macros.map(renderMacro) : empty}
              </div>
            ),
        )}
        {!items.length && empty}
        {!!items.length && !active && (
          <small className="v-empty">
            {t("Apri una sezione per vedere le macro")}
          </small>
        )}
      </div>
    </>
  );
}
