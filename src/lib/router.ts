import { useCallback, useEffect, useState } from 'react';
import type { RouteName } from './types';

const PATHS: Record<RouteName, string> = {
  landing: '/',
  command: '/command',
  defense: '/defense',
  people: '/people',
  clinic: '/clinic',
  isolate: '/isolate',
  continuity: '/continuity',
  notify: '/notify',
  recover: '/recover',
  readiness: '/readiness',
  drill: '/drill',
};

export function pathFor(route: RouteName): string {
  return PATHS[route];
}

function routeFromPath(pathname: string): RouteName {
  const clean = pathname.replace(/\/+$/, '') || '/';
  const found = (Object.entries(PATHS) as Array<[RouteName, string]>).find(([, path]) => path === clean);
  return found ? found[0] : 'landing';
}

export function useRouter() {
  const [route, setRoute] = useState<RouteName>(() =>
    typeof window === 'undefined' ? 'landing' : routeFromPath(window.location.pathname),
  );

  useEffect(() => {
    const onPop = () => {
      setRoute(routeFromPath(window.location.pathname));
      window.scrollTo(0, 0);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = useCallback((next: RouteName, opts?: { hash?: string }) => {
    const path = PATHS[next];
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
    setRoute(next);
    if (opts?.hash) {
      window.setTimeout(() => {
        const el = document.getElementById(opts.hash as string);
        el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 40);
    } else {
      window.scrollTo(0, 0);
    }
  }, []);

  return { route, navigate };
}
