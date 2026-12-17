// Loading wave. Styles are `.loading-wave` / `.loading-bar` in index.css
// (was styled-components, removed to shrink the bundle: P4).
const Spinner = () => (
  <div className="flex justify-center">
    <div className="loading-wave">
      <div className="loading-bar" />
      <div className="loading-bar" />
      <div className="loading-bar" />
      <div className="loading-bar" />
    </div>
  </div>
);

export default Spinner;
