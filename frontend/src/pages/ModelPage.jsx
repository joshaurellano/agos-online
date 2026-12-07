import { lazy, Suspense } from 'react';
import { useSearchParams } from 'react-router-dom';
import { TabBar } from '../components/ui';
import PageLoader from '../components/PageLoader';

// One staff page for everything about the forecast model:
//   Accuracy        how well it did against what actually happened
//   How it decides  what drives its forecasts
// These used to be two separate sidebar items (Forecast vs Actual, ML Analytics).
const ForecastAccuracyPage = lazy(() => import('./ForecastAccuracyPage'));
const AnalyticsPage = lazy(() => import('./AnalyticsPage'));

const TABS = [
  { key: 'accuracy', label: 'Accuracy' },
  { key: 'how',      label: 'How it decides' },
];

export default function ModelPage() {
  const [params, setParams] = useSearchParams();
  const requested = params.get('tab');
  const active = TABS.some((t) => t.key === requested) ? requested : 'accuracy';
  const select = (key) => setParams({ tab: key }, { replace: true });

  return (
    <div>
      <TabBar idPrefix="model" label="Model sections" tabs={TABS} active={active} onChange={select} />
      <div
        id={`model-panel-${active}`}
        role="tabpanel"
        aria-labelledby={`model-tab-${active}`}
        style={{ paddingTop: 14 }}
      >
        <Suspense fallback={<PageLoader />}>
          {active === 'accuracy' ? <ForecastAccuracyPage embedded /> : <AnalyticsPage />}
        </Suspense>
      </div>
    </div>
  );
}
