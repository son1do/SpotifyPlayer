import { useEffect, useRef, useState } from 'react';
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
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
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

  return (
    <div ref={containerRef} className={`view-mode-menu is-${variant} no-drag`}>
      <button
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

      {open && variant === 'mini' && (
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
      )}

      {open && variant !== 'mini' && (
        <div className="view-mode-dropdown no-drag" role="menu" aria-label="表示モード選択">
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
      )}
    </div>
  );
}
