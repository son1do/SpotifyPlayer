import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SettingsView } from './SettingsView';

function createProps(overrides: Partial<React.ComponentProps<typeof SettingsView>> = {}) {
  return {
    clientId: 'existing-client-id',
    theme: 'dark' as const,
    backgroundEffect: 'aurora' as const,
    startupViewMode: 'last' as const,
    uiScale: 1 as const,
    showLyrics: true,
    enableWebPlayback: false,
    autoSwitchWebPlayback: true,
    widevineStatus: { available: true, ready: true, detail: '4.10.2891.0' },
    webPlaybackStatus: {
      state: 'disabled' as const,
      deviceId: null,
      deviceName: 'Spotify Mini Player',
      message: null,
    },
    authStatus: {
      authenticated: true,
      hasClientId: true,
      redirectUri: 'http://127.0.0.1:43821/callback',
    },
    appVersion: '0.1.0',
    updateInfo: null,
    updateChecking: false,
    canCloseToPlayer: true,
    authBusy: false,
    errorMessage: null,
    onSaveClientId: vi.fn().mockResolvedValue(undefined),
    onChangeTheme: vi.fn().mockResolvedValue(undefined),
    onChangeBackgroundEffect: vi.fn().mockResolvedValue(undefined),
    onChangeStartupViewMode: vi.fn().mockResolvedValue(undefined),
    onChangeUiScale: vi.fn().mockResolvedValue(undefined),
    onToggleShowLyrics: vi.fn().mockResolvedValue(undefined),
    onToggleWebPlayback: vi.fn().mockResolvedValue(undefined),
    onToggleAutoSwitchWebPlayback: vi.fn().mockResolvedValue(undefined),
    onActivateWebPlayback: vi.fn().mockResolvedValue(undefined),
    onCheckUpdates: vi.fn().mockResolvedValue(undefined),
    onLogin: vi.fn().mockResolvedValue(undefined),
    onLogout: vi.fn().mockResolvedValue(undefined),
    onBack: vi.fn(),
    onCloseApp: vi.fn(),
    ...overrides,
  };
}

describe('SettingsView', () => {
  it('masks Client ID by default and toggles visibility on click', () => {
    render(<SettingsView {...createProps()} />);
    const input = screen.getByLabelText('Spotify Client ID') as HTMLInputElement;
    expect(input.type).toBe('password');

    fireEvent.click(screen.getByRole('button', { name: 'Client ID を表示' }));
    expect(input.type).toBe('text');

    fireEvent.click(screen.getByRole('button', { name: 'Client ID を隠す' }));
    expect(input.type).toBe('password');
  });

  it('skips onSaveClientId on blur when unchanged and saves trimmed value when changed', () => {
    const props = createProps();
    render(<SettingsView {...props} />);
    const input = screen.getByLabelText('Spotify Client ID');

    fireEvent.blur(input);
    expect(props.onSaveClientId).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: '  new-client-id  ' } });
    fireEvent.blur(input);
    expect(props.onSaveClientId).toHaveBeenCalledWith('new-client-id');
  });

  it('triggers callbacks for background effect, startup mode, and theme buttons', () => {
    const props = createProps();
    render(<SettingsView {...props} />);

    fireEvent.click(screen.getByRole('button', { name: 'レイン' }));
    expect(props.onChangeBackgroundEffect).toHaveBeenCalledWith('rain');

    fireEvent.click(screen.getByRole('button', { name: '大画面' }));
    expect(props.onChangeStartupViewMode).toHaveBeenCalledWith('expanded');

    fireEvent.click(screen.getByRole('button', { name: 'Vibrant' }));
    expect(props.onChangeTheme).toHaveBeenCalledWith('vibrant');
  });

  it('shows auto-switch toggle only when built-in web playback is enabled', () => {
    const props = createProps({ enableWebPlayback: false });
    const { rerender } = render(<SettingsView {...props} />);
    expect(screen.queryByText('接続時に自動で再生先へ切替')).not.toBeInTheDocument();

    const enabledProps = createProps({ enableWebPlayback: true });
    rerender(<SettingsView {...enabledProps} />);
    expect(screen.getByText('接続時に自動で再生先へ切替')).toBeInTheDocument();
  });

  it('syncs draft Client ID input when clientId prop updates externally', () => {
    const props = createProps({ clientId: 'initial-id' });
    const { rerender } = render(<SettingsView {...props} />);
    const input = screen.getByLabelText('Spotify Client ID') as HTMLInputElement;
    expect(input.value).toBe('initial-id');

    rerender(<SettingsView {...createProps({ clientId: 'updated-from-store' })} />);
    expect(input.value).toBe('updated-from-store');
  });

  it('renders VMP signature and OAuth credential health status card', () => {
    render(
      <SettingsView
        {...createProps({
          credentialHealth: {
            vmp: { severity: 'warning', label: '残り 12 日', detail: '2030-07-18 まで' },
            auth: { severity: 'error', label: '失効', detail: '再ログインしてください' },
            clientId: { severity: 'ok', label: '設定済み', detail: 'PKCE 認証で利用中' },
            hasWarning: true,
            hasError: true,
          },
        })}
      />
    );

    expect(screen.getByText('署名・認証の有効期限')).toBeInTheDocument();
    expect(screen.getByText('残り 12 日')).toBeInTheDocument();
    expect(screen.getByText('失効')).toBeInTheDocument();
  });
});
