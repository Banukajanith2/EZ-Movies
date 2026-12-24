/** Recent search terms under the empty navbar search box (F24), YouTube-style (owner): text only, no thumbnails. Clicking one runs that search. */
const RecentSearches = ({ terms, onPick, onRemove, onClear }) => {
  if (!terms.length) return null;
  return (
    <div className="navbar-search-dropdown">
      <div className="nav-recent">
        <ul className="max-h-[calc(100vh-250px)] overflow-y-auto" aria-label="Recent searches">
          {terms.map((term) => (
            <li key={term} className="nav-recent-row">
              <button type="button" className="nav-recent-term" onClick={() => onPick(term)}>
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8m0-5v5h5m4-1v5l4 2" />
                </svg>
                <span>{term}</span>
              </button>
              <button type="button" className="nav-recent-remove" onClick={() => onRemove(term)} aria-label={`Remove "${term}" from recent searches`}>
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
                </svg>
              </button>
            </li>
          ))}
        </ul>
        <button type="button" className="nav-recent-clear" onClick={onClear}>
          Clear all
        </button>
      </div>
    </div>
  );
};

export default RecentSearches;
