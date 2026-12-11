export const SIDEBAR_PINNED_KEY = 'alphaci.sidebar.pinned';

export const SIDEBAR_PINNED_ATTRIBUTE = 'data-sidebar-pinned';

export function sidebarPinnedFrom(stored: string | null): boolean {
  return stored === '1';
}

export function storedSidebarPinned(pinned: boolean): '1' | '0' {
  return pinned ? '1' : '0';
}

export const SIDEBAR_PIN_BOOT_SCRIPT =
  `try{if(localStorage.getItem(${JSON.stringify(SIDEBAR_PINNED_KEY)})==="1")` +
  `document.documentElement.setAttribute(${JSON.stringify(SIDEBAR_PINNED_ATTRIBUTE)},"true")}catch(e){}`;
