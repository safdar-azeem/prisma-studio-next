import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { StudioThemeMode } from "./context";
import { StudioThemeToggle } from "./StudioThemeToggle";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const setThemeModeMock = vi.fn<(themeMode: StudioThemeMode) => void>();

let themeMode: StudioThemeMode = "system";
let isDarkMode = true;

vi.mock("./context", () => ({
  useStudio: () => ({
    isDarkMode,
    setThemeMode: setThemeModeMock,
    themeMode,
  }),
}));

function click(element: Element) {
  element.dispatchEvent(
    new MouseEvent("click", {
      bubbles: true,
      cancelable: true,
    }),
  );
}

describe("StudioThemeToggle", () => {
  beforeEach(() => {
    themeMode = "system";
    isDarkMode = true;
    setThemeModeMock.mockReset();
  });

  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("exposes Light, Dark, and System options that write through setThemeMode", async () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(<StudioThemeToggle />);
    });

    const trigger = container.querySelector(
      '[data-testid="studio-theme-toggle"]',
    );

    expect(trigger?.getAttribute("aria-label")).toBe("Theme: system");

    act(() => {
      if (trigger) {
        click(trigger);
      }
    });

    await act(async () => {
      await Promise.resolve();
    });

    const menuItems = [
      ...document.querySelectorAll('[role="menuitemradio"]'),
    ].map((element) => element.textContent?.replace(/\s+/g, " ").trim());

    expect(menuItems).toEqual(["Light", "Dark", "System"]);

    const lightOption = [
      ...document.querySelectorAll('[role="menuitemradio"]'),
    ].find(
      (element) =>
        element.textContent?.replace(/\s+/g, " ").trim() === "Light",
    );

    if (!(lightOption instanceof HTMLElement)) {
      throw new Error("Expected Light theme option");
    }

    act(() => {
      click(lightOption);
    });

    expect(setThemeModeMock).toHaveBeenCalledWith("light");

    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it("reflects an explicit dark preference on the trigger", () => {
    themeMode = "dark";
    isDarkMode = true;

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(<StudioThemeToggle />);
    });

    expect(
      container
        .querySelector('[data-testid="studio-theme-toggle"]')
        ?.getAttribute("aria-label"),
    ).toBe("Theme: dark");

    act(() => {
      root.unmount();
    });
    container.remove();
  });
});
