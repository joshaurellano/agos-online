import { useNavigate } from 'react-router-dom';
import Swal from 'sweetalert2';
import { useAuth } from '../hooks/useAuth';
import { useLanguage } from '../hooks/useLanguage';
import { useDataSource } from '../hooks/useDataSource';
import { isAdmin } from '../lib/roles';
import { LuMenu } from 'react-icons/lu';

export default function Topbar({ title, onMenuClick, menuOpen, alertLevel }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { t } = useLanguage();
  const { isMock, toggleDataSource } = useDataSource();

  const levelColors = { NORMAL: '#22c55e', ADVISORY: '#eab308', WARNING: '#f97316', CRITICAL: '#ef4444' };
  const levelColor = levelColors[alertLevel] || '#22c55e';

  const handleToggleDataSource = async () => {
    const switchingTo = isMock ? 'live' : 'mock';
    const result = await Swal.fire({
      title: switchingTo === 'mock' ? 'Switch to Mock Data?' : 'Switch to Live Data?',
      html: switchingTo === 'mock'
        ? '<p style="color:#8da4be">The dashboard will use the <strong style="color:#eab308">mock API server</strong> for predictions and forecasts.</p>'
        : '<p style="color:#8da4be">The dashboard will reconnect to the <strong style="color:#22c55e">live model server</strong> for real predictions and forecasts.</p>',
      icon: 'question',
      background: '#0d1f3c', color: '#e2eaf5',
      showCancelButton: true,
      confirmButtonText: 'Switch',
      confirmButtonColor: switchingTo === 'mock' ? '#eab308' : '#0ea5e9',
      cancelButtonColor: '#334155',
    });

    if (result.isConfirmed) {
      toggleDataSource();
      Swal.fire({
        title: switchingTo === 'mock' ? 'Mock Data Active' : 'Live Data Active',
        text: switchingTo === 'mock'
          ? 'AGOS is now displaying simulated data from the mock server.'
          : 'AGOS is now displaying real-time data from the live model server.',
        icon: 'success',
        background: '#0d1f3c', color: '#e2eaf5',
        confirmButtonColor: '#0ea5e9',
        timer: 4000, timerProgressBar: true,
      });
    }
  };

  return (
    <div className="topbar">
      <div className="topbar-left">
        <button
          type="button"
          onClick={onMenuClick}
          className="mobile-menu-btn"
          aria-label="Open navigation menu"
          aria-expanded={!!menuOpen}
          aria-controls="app-sidebar"
        >
          <LuMenu size={22} aria-hidden="true" />
        </button>
        <div className="topbar-titles">
          <h1 style={{ fontFamily: 'var(--font-display)', fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
            {title}
          </h1>
          <div className="topbar-sub">Barangay Triangulo, Naga City · Bicol Region</div>
        </div>
        <button
          type="button"
          className="topbar-status hide-mobile"
          style={{ '--lvl': levelColor, cursor: 'pointer', font: 'inherit' }}
          title={`${t(`alertLevel.${alertLevel}.desc`)} (tap for what each level means)`}
          onClick={() => navigate('/help#help-levels-title')}
        >
          <span className="topbar-status-dot" aria-hidden="true" />
          {t(`alertLevel.${alertLevel}.name`)}
        </button>
      </div>

      <div className="topbar-controls">

        {/* Dev-only, admin-only: Live / Mock data source toggle.
            import.meta.env.DEV is Vite's build-time flag — true in `npm run dev`
            and dev-mode builds, false in production builds, so this button
            (and the ability to flip to mock data) never ships to prod. */}
        {import.meta.env.DEV && isAdmin(user) && (
          <button
            className="btn"
            onClick={handleToggleDataSource}
            title={isMock
              ? 'Currently using MOCK data — click to switch to live data'
              : 'Currently using LIVE data — click to switch to mock data'}
            style={{
              background: isMock ? '#eab308' : '#22c55e',
              color: '#0d1f3c',
              fontSize: '0.78rem',
              fontWeight: 700,
              padding: '8px 14px',
              border: 'none',
            }}
          >
            <span>{isMock ? 'MOCK' : 'LIVE'}<span className="hide-mobile"> DATA</span></span>
            <span style={{ fontSize: '0.85rem', opacity: 0.7 }}>⇄</span>
          </button>
        )}

      </div>

    </div>
  );
}
