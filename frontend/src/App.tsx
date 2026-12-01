import { useCallback, useEffect, useMemo, useState } from 'react';
import { AdminClient, ApiError, SESSION_EXPIRED_EVENT, readBootstrap } from './api/client';
import type { PanelSchemaResponse, ShellBootstrap } from './api/types';
import { AdminShell } from './components/layout/AdminShell';
import { CommandPalette } from './components/layout/CommandPalette';
import { Button, buttonClass } from './components/ui/Button';
import { Modal } from './components/ui/Modal';
import { Skeleton } from './components/ui/Skeleton';
import { PanelRefreshContext } from './hooks/usePanelRefresh';
import { ToastProvider } from './hooks/useToast';
import { useTheme } from './hooks/useTheme';
import { DashboardPage } from './pages/DashboardPage';
import { ResourceListPage } from './pages/ResourceListPage';
import { ResourceRecordPage } from './pages/ResourceRecordPage';
import { Link, RouterProvider, useRouter, type AdminRoute } from './router';

export function App() {
  const bootstrap = useMemo(readBootstrap, []);
  const client = useMemo(() => new AdminClient(bootstrap.api_base), [bootstrap]);

  return (
    <ToastProvider>
      <RouterProvider basePath={bootstrap.base_path}>
        <Panel client={client} bootstrap={bootstrap} />
      </RouterProvider>
    </ToastProvider>
  );
}

function pageTitle(route: AdminRoute, panel: PanelSchemaResponse | null): string | null {
  if (route.kind === 'dashboard') return 'Dashboard';
  if (route.kind === 'not_found') return 'Not found';
  const resource = panel?.resources.find((candidate) => candidate.slug === route.slug);
  if (!resource) return null;
  if (route.kind === 'resource_create') return `New ${resource.label.toLowerCase()}`;
  return resource.plural_label;
}

function Panel({ client, bootstrap }: { client: AdminClient; bootstrap: ShellBootstrap }) {
  const { route, visit } = useRouter();
  const { appearance, setAppearance } = useTheme();
  const [panel, setPanel] = useState<PanelSchemaResponse | null>(null);
  const [failure, setFailure] = useState<Error | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [sessionExpired, setSessionExpired] = useState(false);

  // The schema is read again on every visit, so the sidebar's badges and the user's permissions
  // keep up with what the user just did. A failed refresh keeps the schema already on screen.
  useEffect(() => {
    let stale = false;
    client
      .getPanel()
      .then((response) => {
        if (stale) return;
        setPanel(response);
        setFailure(null);
      })
      .catch((error: unknown) => {
        if (!stale) setFailure(error instanceof Error ? error : new Error('The panel could not be loaded.'));
      });
    return () => {
      stale = true;
    };
  }, [client, visit, attempt]);

  const accent = panel?.accent ?? bootstrap.accent;
  useEffect(() => {
    document.documentElement.dataset.accent = accent;
  }, [accent]);

  const brand = panel?.brand ?? bootstrap.brand;
  const title = pageTitle(route, panel);
  useEffect(() => {
    document.title = title ? `${title} · ${brand}` : brand;
  }, [title, brand]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    const onSessionExpired = () => setSessionExpired(true);

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener(SESSION_EXPIRED_EVENT, onSessionExpired);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener(SESSION_EXPIRED_EVENT, onSessionExpired);
    };
  }, []);

  const closePalette = useCallback(() => setPaletteOpen(false), []);
  const openPalette = useCallback(() => setPaletteOpen(true), []);
  const refresh = useCallback(() => setAttempt((count) => count + 1), []);

  const sessionModal = (
    <Modal
      open={sessionExpired}
      onClose={() => setSessionExpired(false)}
      title="Your session has expired"
      description="Reload the page to continue. Anything you haven’t saved will be lost, so copy it somewhere first."
      footer={
        <>
          <Button variant="ghost" onClick={() => setSessionExpired(false)}>
            Not now
          </Button>
          <Button variant="primary" onClick={() => window.location.reload()}>
            Reload
          </Button>
        </>
      }
    />
  );

  if (!panel) {
    return (
      <div className="admin-canvas flex min-h-screen items-center justify-center p-6">
        {failure && !sessionExpired ? (
          <div className="flex max-w-md flex-col items-center gap-3 text-center">
            <p className="text-base font-medium text-zinc-800 dark:text-white">
              {failure instanceof ApiError && failure.status === 403
                ? 'You don’t have access to this panel'
                : `Couldn’t load ${brand}`}
            </p>
            <p className="admin-muted text-sm">{failure.message}</p>
            <Button onClick={refresh}>Try again</Button>
          </div>
        ) : (
          <div className="flex w-full max-w-sm flex-col gap-3" role="status" aria-label="Loading">
            <Skeleton className="h-6 w-40" />
            <Skeleton className="h-4" />
            <Skeleton className="h-4 w-2/3" />
          </div>
        )}
        {sessionModal}
      </div>
    );
  }

  return (
    <PanelRefreshContext.Provider value={refresh}>
      <AdminShell
        panel={panel}
        appearance={appearance}
        setAppearance={setAppearance}
        onOpenCommandPalette={openPalette}
      >
        <Page client={client} panel={panel} route={route} visit={visit} />
      </AdminShell>
      <CommandPalette
        open={paletteOpen}
        onClose={closePalette}
        panel={panel}
        client={client}
        appearance={appearance}
        setAppearance={setAppearance}
      />
      {sessionModal}
    </PanelRefreshContext.Provider>
  );
}

function Page({
  client,
  panel,
  route,
  visit,
}: {
  client: AdminClient;
  panel: PanelSchemaResponse;
  route: AdminRoute;
  visit: number;
}) {
  if (route.kind === 'dashboard') {
    return <DashboardPage key={visit} client={client} panel={panel} />;
  }

  if (route.kind !== 'not_found') {
    const resource = panel.resources.find((candidate) => candidate.slug === route.slug);
    if (resource) {
      // Keyed by the visit, so each page starts from its URL instead of the last page's state.
      const key = `${resource.slug}:${visit}`;
      if (route.kind === 'resource_list') return <ResourceListPage key={key} client={client} resource={resource} />;
      if (route.kind === 'resource_create') {
        return <ResourceRecordPage key={key} client={client} resource={resource} recordId={null} />;
      }
      return <ResourceRecordPage key={key} client={client} resource={resource} recordId={route.id} />;
    }
  }

  return (
    <div className="flex flex-col items-center gap-3 py-24 text-center">
      <p className="text-base font-medium text-zinc-800 dark:text-white">Page not found</p>
      <p className="admin-muted text-sm">This page doesn’t exist, or you don’t have access to it.</p>
      <Link to="/" className={buttonClass('outline', 'sm')}>
        Back to the dashboard
      </Link>
    </div>
  );
}
