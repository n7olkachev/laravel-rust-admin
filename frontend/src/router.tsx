import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export type AdminRoute =
  | { kind: 'dashboard' }
  | { kind: 'resource_list'; slug: string }
  | { kind: 'resource_create'; slug: string }
  /** One record: its edit form, or its details when the user may not edit it. */
  | { kind: 'resource_record'; slug: string; id: string }
  | { kind: 'not_found'; path: string };

interface RouterValue {
  route: AdminRoute;
  /**
   * Changes on every navigation, including Back and Forward, and on a navigation to the page
   * the user is already on. A page keyed by it starts fresh each time it's visited.
   */
  visit: number;
  /** Goes to a path inside the panel, such as `/resources/posts`. */
  navigate: (target: string) => void;
  /** The full URL path for a path inside the panel, for a link's `href`. */
  href: (target: string) => string;
}

const RouterContext = createContext<RouterValue | null>(null);

function decode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

function parseRoute(pathname: string, base: string): AdminRoute {
  if (pathname !== base && !pathname.startsWith(`${base}/`)) {
    return { kind: 'not_found', path: pathname };
  }

  const segments = pathname.slice(base.length).split('/').filter(Boolean).map(decode);

  if (segments.length === 0) return { kind: 'dashboard' };

  if (segments[0] === 'resources' && segments.length >= 2) {
    const slug = segments[1];
    if (segments.length === 2) return { kind: 'resource_list', slug };
    if (segments.length === 3 && segments[2] === 'create') return { kind: 'resource_create', slug };
    if (segments.length === 3) return { kind: 'resource_record', slug, id: segments[2] };
  }

  return { kind: 'not_found', path: pathname };
}

export function RouterProvider({ basePath, children }: { basePath: string; children: React.ReactNode }) {
  const base = basePath.replace(/\/+$/, '');
  const [location, setLocation] = useState(() => ({ pathname: window.location.pathname, visit: 0 }));

  useEffect(() => {
    const onPopState = () => {
      setLocation((current) => ({ pathname: window.location.pathname, visit: current.visit + 1 }));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const href = useCallback(
    (target: string) => {
      // The server sends some links, such as a widget's, with the panel's path already on them.
      if (target === base || target.startsWith(`${base}/`) || target.startsWith(`${base}?`)) return target;
      if (target === '' || target === '/') return base || '/';
      return `${base}${target.startsWith('/') ? target : `/${target}`}`;
    },
    [base],
  );

  const navigate = useCallback(
    (target: string) => {
      if (/^[a-z][a-z0-9+.-]*:/i.test(target)) {
        window.location.assign(target);
        return;
      }

      const url = href(target);
      const pathname = url.split(/[?#]/)[0];
      window.history.pushState(null, '', url);
      setLocation((current) => ({ pathname, visit: current.visit + 1 }));
      window.scrollTo(0, 0);
    },
    [href],
  );

  const value = useMemo<RouterValue>(
    () => ({ route: parseRoute(location.pathname, base), visit: location.visit, navigate, href }),
    [location, base, navigate, href],
  );

  return <RouterContext.Provider value={value}>{children}</RouterContext.Provider>;
}

export function useRouter(): RouterValue {
  const value = useContext(RouterContext);
  if (!value) throw new Error('useRouter must be used inside a RouterProvider');
  return value;
}

/**
 * A link to a path inside the panel. A plain click navigates without reloading the page, and a
 * modified click (a new tab, a new window) is left to the browser.
 */
export const Link = React.forwardRef<
  HTMLAnchorElement,
  Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & { to: string }
>(function Link({ to, onClick, children, ...rest }, ref) {
  const { navigate, href } = useRouter();

  return (
    <a
      ref={ref}
      href={href(to)}
      onClick={(e) => {
        onClick?.(e);
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        navigate(to);
      }}
      {...rest}
    >
      {children}
    </a>
  );
});
