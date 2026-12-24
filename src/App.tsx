import { useRouter } from './lib/router';
import { Landing } from './pages/Landing';
import { Command } from './pages/Command';
import { Defense } from './pages/Defense';
import { People } from './pages/People';
import { Clinic } from './pages/Clinic';
import { Isolate } from './pages/Isolate';
import { Continuity } from './pages/Continuity';
import { Notify } from './pages/Notify';
import { Recover } from './pages/Recover';
import { Readiness } from './pages/Readiness';
import { Drill } from './pages/Drill';
import { Shell } from './components/Shell';
import { Toaster } from './components/ui';
import { useLang } from './lib/i18n';

export default function App() {
  // Subscribe so dates and locale-aware helpers re-render when the language changes.
  useLang();
  const { route, navigate } = useRouter();

  if (route === 'landing') {
    return (
      <>
        <Landing navigate={navigate} />
        <Toaster />
      </>
    );
  }

  let page = <Command navigate={navigate} />;
  if (route === 'defense') page = <Defense navigate={navigate} />;
  if (route === 'people') page = <People navigate={navigate} />;
  if (route === 'clinic') page = <Clinic navigate={navigate} />;
  if (route === 'isolate') page = <Isolate navigate={navigate} />;
  if (route === 'continuity') page = <Continuity navigate={navigate} />;
  if (route === 'notify') page = <Notify navigate={navigate} />;
  if (route === 'recover') page = <Recover navigate={navigate} />;
  if (route === 'readiness') page = <Readiness navigate={navigate} />;
  if (route === 'drill') page = <Drill navigate={navigate} />;

  return (
    <>
      <Shell route={route} navigate={navigate}>
        {page}
      </Shell>
      <Toaster />
    </>
  );
}
