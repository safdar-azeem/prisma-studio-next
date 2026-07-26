import { Laptop, Moon, Sun } from "lucide-react";

import { Button } from "../components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "../components/ui/dropdown-menu";
import { type StudioThemeMode, useStudio } from "./context";

const THEME_OPTIONS = [
  {
    icon: Sun,
    label: "Light",
    value: "light",
  },
  {
    icon: Moon,
    label: "Dark",
    value: "dark",
  },
  {
    icon: Laptop,
    label: "System",
    value: "system",
  },
] as const satisfies ReadonlyArray<{
  icon: typeof Sun;
  label: string;
  value: StudioThemeMode;
}>;

/**
 * Header control for Studio appearance.
 *
 * Writes through the shared `themeMode` / `setThemeMode` Studio UI state so the
 * command-palette appearance controls and this menu stay on one preference.
 */
export function StudioThemeToggle() {
  const { isDarkMode, setThemeMode, themeMode } = useStudio();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          aria-label={`Theme: ${themeMode}`}
          data-testid="studio-theme-toggle"
          size="icon"
          title="Theme"
          variant="outline"
        >
          {themeMode === "system" ? (
            <Laptop data-icon="inline-start" />
          ) : isDarkMode ? (
            <Moon data-icon="inline-start" />
          ) : (
            <Sun data-icon="inline-start" />
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-40 font-sans">
        <DropdownMenuRadioGroup
          value={themeMode}
          onValueChange={(value) => {
            if (value === "light" || value === "dark" || value === "system") {
              setThemeMode(value);
            }
          }}
        >
          {THEME_OPTIONS.map((option) => {
            const OptionIcon = option.icon;

            return (
              <DropdownMenuRadioItem
                key={option.value}
                className="gap-2 pl-8"
                value={option.value}
              >
                <OptionIcon className="size-4 shrink-0 opacity-70" />
                <span>{option.label}</span>
              </DropdownMenuRadioItem>
            );
          })}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
