import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  ChevronDown,
  Disc3,
  LayoutList,
  Minimize2,
  PanelRightOpen,
  X,
} from 'lucide-react';
import type { ViewMode } from '../../shared/types';

interface ViewModeMenuProps {
  currentMode: ViewMode;
  onChangeMode: (mode: ViewMode) => void;
  variant?: 'default' | 'cover' | 'mini';
  onBeforeOpen?: () => void;
}

const MODE_ITEMS: Array<{
  mode: ViewMode;
  label: string;
  shortLabel: string;
  Icon: typeof LayoutList;
}> = [
  { mode: 'normal', label: '通常モード', shortLabel: '通常', Icon: LayoutList },
  { mode: 'expanded', label: '大画面モード', shortLabel: '大画面', Icon: PanelRightOpen },
  { mode: 'cover', label: 'カバーモード', shortLabel: 'カバー', Icon: Disc3 },
  { mode: 'mini', label: 'ミニモード', shortLabel: 'ミニ', Icon: Minimize2 },
];

export function ViewModeMenu({
  currentMode,
  onChangeMode,
  variant = 'default',
  onBeforeOpen,
}: ViewModeMenuProps) {
  const [open, setOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; right: number }>({ top: 36, right: 10 });
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    const handleResize = () => {
      setOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleResize);
    };
  }, [open]);

  const currentItem = MODE_ITEMS.find((item) => item.mode === currentMode) ?? MODE_ITEMS[0];
  const CurrentIcon = currentItem.Icon;
  const iconSize = variant === 'mini' ? 11 : variant === 'cover' ? 12 : 13;

  const handleToggle = () => {
    setOpen((prev) => {
      const next = !prev;
      if (next) {
        onBeforeOpen?.();
        if (triggerRef.current) {
          const rect = triggerRef.current.getBoundingClientRect();
          setMenuPos({
            top: Math.round(rect.bottom + 5),
            right: Math.max(8, Math.round(window.innerWidth - rect.right)),
          });
        }
      }
      return next;
    });
  };

  const handleSelect = (mode: ViewMode) => {
    setOpen(false);
    if (mode !== currentMode) {
      onChangeMode(mode);
    }
  };

  const portalContent =
    open &&
    (variant === 'mini' ? (
      <>
        <div
          className="view-mode-backdrop no-drag"
          onMouseDown={() => setOpen(false)}
          aria-hidden="true"
        />
        <div className="view-mode-mini-overlay no-drag" role="menu" aria-label="表示モード選択">
          {MODE_ITEMS.map(({ mode, shortLabel, Icon }) => {
            const active = mode === currentMode;
            return (
              <button
                key={mode}
                type="button"
                role="menuitemradio"
                aria-checked={active}
                className={`view-mode-mini-item ${active ? 'is-selected' : ''}`}
                onClick={() => handleSelect(mode)}
              >
                <Icon size={12} />
                <span>{shortLabel}</span>
              </button>
            );
          })}
          <button
            type="button"
            className="icon-btn view-mode-mini-close"
            onClick={() => setOpen(false)}
            aria-label="閉じる"
          >
            <X size={11} />
          </button>
        </div>
      </>
    ) : (
      <>
        <div
          className="view-mode-backdrop no-drag"
          onMouseDown={() => setOpen(false)}
          aria-hidden="true"
        />
        <div
          className={`view-mode-dropdown is-${variant} no-drag`}
          style={{ top: `${menuPos.top}px`, right: `${menuPos.right}px` }}
          role="menu"
          aria-label="表示モード選択"
        >
          {MODE_ITEMS.map(({ mode, label, Icon }) => {
            const active = mode === currentMode;
            return (
              <button
                key={mode}
                type="button"
                role="menuitemradio"
                aria-checked={active}
                className={`view-mode-option ${active ? 'is-selected' : ''}`}
                onClick={() => handleSelect(mode)}
              >
                <Icon size={13} />
                <span className="view-mode-option-label">{label}</span>
                {active && <Check size={12} className="view-mode-check" />}
              </button>
            );
          })}
        </div>
      </>
    ));

  return (
    <div className={`view-mode-menu is-${variant} no-drag`}>
      <button
        ref={triggerRef}
        type="button"
        className={`icon-btn view-mode-trigger ${variant === 'cover' ? 'cover-icon-btn' : ''} ${open ? 'is-active' : ''}`}
        onClick={handleToggle}
        title={`表示モード切替（現在: ${currentItem.label}）`}
        aria-label="表示モードを切り替え"
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <CurrentIcon size={iconSize} />
        {variant !== 'mini' && <ChevronDown size={9} className="view-mode-chevron" />}
      </button>
      {portalContent && createPortal(portalContent, document.body)}
    </div>
  );
}
