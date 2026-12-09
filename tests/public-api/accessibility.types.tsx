import { Button } from '@altertable/data-app-react';
import { AppIcon, MenuButton } from '@altertable/data-app-react/ui';

// Text content names a button, so text sizes need no explicit name.
export const textButton = <Button>Refresh</Button>;
export const compactButton = <Button size="compact">Refresh</Button>;

// Icon sizes have no text to name them: they require aria-label or aria-labelledby.
export const labeledIcon = (
  <Button size="icon" aria-label="Refresh">
    <AppIcon name="refresh" />
  </Button>
);
export const labelledByIcon = (
  <Button size="icon-compact" aria-labelledby="refresh-label">
    <AppIcon name="refresh" />
  </Button>
);
export const labeledMenuIcon = (
  <MenuButton size="icon-compact" aria-label="More actions">
    <AppIcon name="moreActions" />
  </MenuButton>
);

export const unnamedIcon = (
  // @ts-expect-error Name an icon button with aria-label or aria-labelledby.
  <Button size="icon">
    <AppIcon name="refresh" />
  </Button>
);
export const unnamedMenuIcon = (
  // @ts-expect-error Name an icon button with aria-label or aria-labelledby.
  <MenuButton size="icon-compact">
    <AppIcon name="moreActions" />
  </MenuButton>
);
