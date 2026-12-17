/**
 * Tab bar for the watch pages' right panel (TV: Episodes · Sources · Where to watch;
 * movie: Sources · Where to watch). The page renders the active panel itself, inside
 * <div className="wp-card-body wp-rail-panel" role="tabpanel" id="rail-tab-panel">.
 *
 * tabs: [{ id, label, count? }]
 */
const RailTabs = ({ tabs, active, onChange, label }) => (
  <div className="wp-tabs" role="tablist" aria-label={label}>
    {tabs.map((tab) => (
      <button
        key={tab.id}
        type="button"
        role="tab"
        id={`rail-tab-${tab.id}`}
        aria-selected={active === tab.id}
        aria-controls="rail-tab-panel"
        className={`wp-tab ${active === tab.id ? "is-active" : ""}`}
        onClick={() => onChange(tab.id)}
      >
        {tab.label}
        {tab.count != null && <span className="wp-tab-count">{tab.count}</span>}
      </button>
    ))}
  </div>
);

export default RailTabs;
