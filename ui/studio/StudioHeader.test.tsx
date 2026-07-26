import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { StudioHeader } from "./StudioHeader";

const toggleNavigationSpy = vi.fn();
const setThemeModeSpy = vi.fn();
const studioContextValue: {
  headerEndContent?: ReactNode;
} = {};

vi.mock("./context", () => ({
  useStudio: () => ({
    isDarkMode: false,
    isNavigationOpen: true,
    setThemeMode: setThemeModeSpy,
    themeMode: "system",
    toggleNavigation: toggleNavigationSpy,
    ...studioContextValue,
  }),
}));

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

describe("StudioHeader", () => {
  beforeEach(() => {
    toggleNavigationSpy.mockClear();
    setThemeModeSpy.mockClear();
    studioContextValue.headerEndContent = undefined;
  });

  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("renders navigation, theme, and custom end controls without a fullscreen button", () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(
        <StudioHeader endContent={<button type="button">Refresh</button>}>
          <span>Filters</span>
        </StudioHeader>,
      );
    });

    const headerEndControls = container.querySelector(
      '[data-testid="studio-header-end-controls"]',
    );
    const themeControls = container.querySelector(
      '[data-testid="studio-header-theme-controls"]',
    );
    const navigationButton = container.querySelector(
      'button[aria-label="Close navigation"]',
    );

    expect(container.textContent).toContain("Filters");
    expect(container.querySelectorAll("button")).toHaveLength(3);
    expect(headerEndControls?.querySelectorAll("button")).toHaveLength(1);
    expect(
      themeControls?.querySelector('[data-testid="studio-theme-toggle"]'),
    ).not.toBeNull();
    expect(navigationButton).not.toBeNull();

    act(() => {
      navigationButton?.dispatchEvent(
        new MouseEvent("click", { bubbles: true }),
      );
    });

    expect(toggleNavigationSpy).toHaveBeenCalledTimes(1);

    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it("keeps the theme control when no custom end content is provided", () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(<StudioHeader />);
    });

    expect(
      container.querySelector('[data-testid="studio-header-end-controls"]'),
    ).toBeNull();
    expect(container.querySelectorAll("button")).toHaveLength(2);
    expect(
      container.querySelector('button[aria-label="Close navigation"]'),
    ).not.toBeNull();
    expect(
      container.querySelector('[data-testid="studio-theme-toggle"]'),
    ).not.toBeNull();

    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it("omits the host-controls wrapper when the host provides no header content", () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(<StudioHeader endContent={<span>View control</span>} />);
    });

    expect(
      container.querySelector('[data-testid="studio-header-host-controls"]'),
    ).toBeNull();
    expect(
      container.querySelector('[data-testid="studio-header-end-controls"]')
        ?.textContent,
    ).toBe("View control");
    expect(
      container.querySelector('[data-testid="studio-theme-toggle"]'),
    ).not.toBeNull();

    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it("skips empty host and view action slots so they do not reserve gap space", () => {
    studioContextValue.headerEndContent = <></>;

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(<StudioHeader endContent={<></>} />);
    });

    const actions = container.querySelector(
      '[data-testid="studio-header-actions"]',
    );

    expect(actions?.className).toContain("gap-3");
    expect(
      container.querySelector('[data-testid="studio-header-host-controls"]'),
    ).toBeNull();
    expect(
      container.querySelector('[data-testid="studio-header-end-controls"]'),
    ).toBeNull();
    expect(
      container.querySelector('[data-testid="studio-theme-toggle"]'),
    ).not.toBeNull();

    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it("keeps a consistent gap-3 between visible header action buttons", () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(
        <StudioHeader
          endContent={
            <>
              <button type="button">History</button>
              <button type="button">Refresh</button>
            </>
          }
        />,
      );
    });

    const actions = container.querySelector(
      '[data-testid="studio-header-actions"]',
    );
    const endControls = container.querySelector(
      '[data-testid="studio-header-end-controls"]',
    );

    expect(actions?.className).toContain("gap-3");
    expect(endControls?.className).toContain("gap-3");
    expect(endControls?.querySelectorAll("button")).toHaveLength(2);

    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it("renders host header content in its own region, separate from view end content", () => {
    studioContextValue.headerEndContent = (
      <button type="button">Host control</button>
    );

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(
        <StudioHeader endContent={<button type="button">Refresh</button>}>
          <span>Filters</span>
        </StudioHeader>,
      );
    });

    const hostControls = container.querySelector(
      '[data-testid="studio-header-host-controls"]',
    );
    const viewControls = container.querySelector(
      '[data-testid="studio-header-end-controls"]',
    );

    expect(hostControls?.textContent).toBe("Host control");
    expect(viewControls?.textContent).toBe("Refresh");
    // Host content must never leak into the view-owned region and vice versa.
    expect(hostControls?.querySelectorAll("button")).toHaveLength(1);
    expect(viewControls?.querySelectorAll("button")).toHaveLength(1);
    expect(
      container.querySelector('[data-testid="studio-theme-toggle"]'),
    ).not.toBeNull();

    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it("renders host header content on headers that provide no view end content", () => {
    studioContextValue.headerEndContent = <span>Host control</span>;

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(<StudioHeader />);
    });

    expect(
      container.querySelector('[data-testid="studio-header-host-controls"]')
        ?.textContent,
    ).toBe("Host control");
    expect(
      container.querySelector('[data-testid="studio-header-end-controls"]'),
    ).toBeNull();
    expect(
      container.querySelector('[data-testid="studio-theme-toggle"]'),
    ).not.toBeNull();

    act(() => {
      root.unmount();
    });
    container.remove();
  });
});
