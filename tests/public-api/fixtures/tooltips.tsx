import {
  injectDataAppStyles,
  Button,
  IconButton,
} from '@altertable/data-app-react';
import {
  HelpPopover,
  Tooltip,
  TooltipProvider,
} from '@altertable/data-app-react/ui';
import { applyAppearance } from '@altertable/data-app/appearance';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { createRoot } from 'react-dom/client';

/** Text that renders after mount from its own state, without a new trigger. */
function LateText() {
  const [text, setText] = useState('');
  useEffect(() => {
    const timeout = window.setTimeout(() => setText('Late help'), 100);
    return () => window.clearTimeout(timeout);
  }, []);
  return <span>{text}</span>;
}

function App() {
  const dialog = useRef<ComponentRef<'dialog'>>(null);
  const portal = useRef<ComponentRef<'div'>>(null);
  const [content, setContent] = useState(true);
  const [mounted, setMounted] = useState(true);
  const [pressed, setPressed] = useState(0);
  const [timing, setTiming] = useState({ delay: 500, skipDelayDuration: 300 });
  // App shortcuts change state without moving focus or the pointer.
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (!event.altKey) return;
      if (event.code === 'KeyC') setContent(value => !value);
      else if (event.code === 'KeyU') setMounted(value => !value);
      else if (event.code === 'KeyQ')
        setTiming({ delay: 100, skipDelayDuration: 1000 });
    }
    document.addEventListener('keydown', shortcut);
    return () => document.removeEventListener('keydown', shortcut);
  }, []);
  return (
    <main style={{ padding: 24, display: 'grid', gap: 24 }}>
      <TooltipProvider {...timing}>
        <section aria-label="Toolbar" style={{ display: 'flex', gap: 24 }}>
          <Tooltip content="First hint">
            <Button
              aria-describedby="existing-description"
              onClick={() => setPressed(value => value + 1)}
            >
              First
            </Button>
          </Tooltip>
          <Tooltip content="Second hint">
            <Button>Second</Button>
          </Tooltip>
          <IconButton
            icon="info"
            label="Information"
            tooltip="Custom component hint"
          />
        </section>
        <span id="existing-description">Existing description</span>
        <output aria-label="Presses">{pressed}</output>
        <Tooltip
          content="Unavailable until data arrives"
          tabIndex={0}
          // eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- Tooltip owns a span wrapper; its accessible name needs group semantics.
          role="group"
          aria-label="Disabled action"
        >
          <Button disabled>Unavailable</Button>
        </Tooltip>
        <Tooltip
          content="Text description"
          tabIndex={0}
          // eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- Tooltip owns a span wrapper; its accessible name needs group semantics.
          role="group"
          aria-label="Text trigger"
        >
          Plain text
        </Tooltip>
        <Tooltip content={content ? 'Dynamic hint' : null}>
          <Button>Dynamic</Button>
        </Tooltip>
        <Button onClick={() => setContent(value => !value)}>
          Toggle content
        </Button>
        {mounted && (
          <Tooltip content="Unmountable hint">
            <Button>Unmountable</Button>
          </Tooltip>
        )}
        <Button onClick={() => setMounted(value => !value)}>
          Toggle trigger
        </Button>
        <div style={{ overflow: 'hidden', height: 32 }}>
          <Tooltip content="Outside the clipping container" portalRoot={portal}>
            <Button>Portal</Button>
          </Tooltip>
        </div>
        <section ref={portal} aria-label="Portal destination" />
        <Button onClick={() => dialog.current?.showModal()}>Open dialog</Button>
        <dialog ref={dialog} aria-label="Tooltip dialog">
          <Tooltip content="Inside the modal">
            <Button>Dialog trigger</Button>
          </Tooltip>
          <Button onClick={() => dialog.current?.close()}>Close dialog</Button>
        </dialog>
        <div style={{ position: 'fixed', bottom: 8, right: 8 }}>
          <Tooltip
            content={'LongUnbrokenDescription'.repeat(16)}
            placement="bottom"
            align="end"
          >
            <Button>Edge</Button>
          </Tooltip>
        </div>
        <Button
          onClick={() => setTiming({ delay: 100, skipDelayDuration: 1000 })}
        >
          Use quick hints
        </Button>
      </TooltipProvider>
      <Tooltip content="Standalone hint">
        <Button>Standalone</Button>
      </Tooltip>
      {/* oxlint-disable-next-line data-app/visible-text-in-name -- checks the runtime default name */}
      <HelpPopover trigger={<span aria-hidden="true">?</span>} label="Details">
        More details
      </HelpPopover>
      {/* Text that changes mid-audit would fail the accessibility gate, so only its test renders it. */}
      {new URLSearchParams(location.search).has('late-text') && (
        <>
          {/* oxlint-disable-next-line data-app/visible-text-in-name -- its text arrives after mount */}
          <HelpPopover trigger={<LateText />} label="Late details">
            Late panel
          </HelpPopover>
        </>
      )}
    </main>
  );
}
injectDataAppStyles();
const theme = new URLSearchParams(location.search).get('theme');
if (theme === 'light' || theme === 'dark') applyAppearance({ theme });
createRoot(document.getElementById('root')!).render(<App />);
