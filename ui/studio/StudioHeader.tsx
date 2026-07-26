import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import {
  Children,
  Fragment,
  isValidElement,
  type ReactNode,
} from "react";

import { Button } from "../components/ui/button";
import { cn } from "../lib/utils";
import { useStudio } from "./context";
import { StudioThemeToggle } from "./StudioThemeToggle";

interface StudioHeaderProps {
  children?: React.ReactNode;
  className?: string;
  endContent?: React.ReactNode;
}

function hasRenderableHeaderContent(content: ReactNode): boolean {
  if (content == null || typeof content === "boolean") {
    return false;
  }

  if (typeof content === "string") {
    return content.trim().length > 0;
  }

  if (typeof content === "number") {
    return true;
  }

  if (Array.isArray(content)) {
    return content.some((child) => hasRenderableHeaderContent(child));
  }

  if (!isValidElement<{ children?: ReactNode }>(content)) {
    return false;
  }

  if (content.type === Fragment) {
    return Children.toArray(content.props.children).some((child) =>
      hasRenderableHeaderContent(child),
    );
  }

  return true;
}

export function StudioHeader(props: StudioHeaderProps) {
  const { toggleNavigation, isNavigationOpen, headerEndContent } = useStudio();
  const hasHostControls = hasRenderableHeaderContent(headerEndContent);
  const hasEndControls = hasRenderableHeaderContent(props.endContent);

  return (
    <div
      className={cn(
        "bg-studio-header-background flex w-full rounded-t-lg border-b border-border bg-card p-2 py-3",
        props.className,
      )}
    >
      <div className="flex w-full items-center gap-3">
        <div className="flex min-w-0 grow items-center gap-3">
          <Button
            aria-label={
              isNavigationOpen ? "Close navigation" : "Open navigation"
            }
            variant="outline"
            size="icon"
            onClick={toggleNavigation}
          >
            {isNavigationOpen ? (
              <PanelLeftClose data-icon="inline-start" />
            ) : (
              <PanelLeftOpen data-icon="inline-start" />
            )}
          </Button>
          {props.children}
        </div>

        <div
          className="flex shrink-0 items-center gap-3"
          data-testid="studio-header-actions"
        >
          {/*
           * Host-provided controls are rendered by every view header so an
           * embedder can surface a single global control (connection picker,
           * environment badge, ...) without forking view components. The slot is
           * intentionally generic: Studio never inspects what it contains beyond
           * skipping empty placeholders so they cannot reserve flex space.
           */}
          {hasHostControls ? (
            <div
              data-testid="studio-header-host-controls"
              className="flex min-w-0 items-center gap-3"
            >
              {headerEndContent}
            </div>
          ) : null}

          {hasEndControls ? (
            <div
              data-testid="studio-header-end-controls"
              className="flex items-center gap-3"
            >
              {props.endContent}
            </div>
          ) : null}

          <div data-testid="studio-header-theme-controls">
            <StudioThemeToggle />
          </div>
        </div>
      </div>
    </div>
  );
}
