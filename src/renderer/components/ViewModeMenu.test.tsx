import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ViewModeMenu } from './ViewModeMenu';

describe('ViewModeMenu', () => {
  it('opens dropdown and switches to selected view mode', () => {
    const onChangeMode = vi.fn();
    render(<ViewModeMenu currentMode="normal" onChangeMode={onChangeMode} />);

    const trigger = screen.getByRole('button', { name: '表示モードを切り替え' });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('menuitemradio', { name: '通常モード' })).toHaveAttribute(
      'aria-checked',
      'true'
    );

    fireEvent.click(screen.getByRole('menuitemradio', { name: '大画面モード' }));
    expect(onChangeMode).toHaveBeenCalledWith('expanded');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });

  it('closes dropdown on Escape key without changing mode', () => {
    const onChangeMode = vi.fn();
    render(<ViewModeMenu currentMode="expanded" onChangeMode={onChangeMode} />);

    const trigger = screen.getByRole('button', { name: '表示モードを切り替え' });
    fireEvent.click(trigger);
    expect(screen.getByRole('menu', { name: '表示モード選択' })).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('menu', { name: '表示モード選択' })).not.toBeInTheDocument();
    expect(onChangeMode).not.toHaveBeenCalled();
  });

  it('renders inline horizontal overlay menu in mini variant', () => {
    const onChangeMode = vi.fn();
    render(<ViewModeMenu currentMode="mini" variant="mini" onChangeMode={onChangeMode} />);

    fireEvent.click(screen.getByRole('button', { name: '表示モードを切り替え' }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'カバー' }));
    expect(onChangeMode).toHaveBeenCalledWith('cover');
  });
});
