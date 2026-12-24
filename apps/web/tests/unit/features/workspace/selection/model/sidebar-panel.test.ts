import {
  isPanelShortcut,
  PANEL_WIDTH,
  panelWidthForKey,
  panelWidthFrom,
  sidebarPinnedFrom,
  storedSidebarPinned,
} from '../../../../../../src/features/workspace/selection/model/sidebar-panel';

describe('left panel rules', () => {
  it('is open until the viewer closes it', () => {
    expect(sidebarPinnedFrom(null)).toBe(true);
    expect(sidebarPinnedFrom('1')).toBe(true);
    expect(sidebarPinnedFrom('0')).toBe(false);
    expect(sidebarPinnedFrom(storedSidebarPinned(false))).toBe(false);
  });

  it('reads a remembered width and keeps it within the limits', () => {
    expect(panelWidthFrom('200')).toBe(200);
    expect(panelWidthFrom('12')).toBe(PANEL_WIDTH.min);
    expect(panelWidthFrom('9000')).toBe(PANEL_WIDTH.max);
    expect(panelWidthFrom(null)).toBe(PANEL_WIDTH.initial);
    expect(panelWidthFrom('wide')).toBe(PANEL_WIDTH.initial);
  });

  it('resizes from the keyboard', () => {
    expect(panelWidthForKey('ArrowRight', 148)).toBe(158);
    expect(panelWidthForKey('ArrowLeft', 142)).toBe(PANEL_WIDTH.min);
    expect(panelWidthForKey('Home', 200)).toBe(PANEL_WIDTH.min);
    expect(panelWidthForKey('End', 200)).toBe(PANEL_WIDTH.max);
    expect(panelWidthForKey('Tab', 200)).toBeNull();
  });

  it('answers Ctrl+B and Cmd+B only', () => {
    const press = (over: object) =>
      isPanelShortcut({
        key: 'b',
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        shiftKey: false,
        ...over,
      });
    expect(press({ ctrlKey: true })).toBe(true);
    expect(press({ metaKey: true, key: 'B' })).toBe(true);
    expect(press({})).toBe(false);
    expect(press({ ctrlKey: true, shiftKey: true })).toBe(false);
    expect(press({ ctrlKey: true, key: 'n' })).toBe(false);
  });
});
