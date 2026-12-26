import Navbar from "./Navbar";
import Spinner from "./Spinner";

/** While a title or person loads: the navbar stays, and the spinner only shows if it takes a moment (F33). */
const PageSpinner = () => (
  <div className="min-h-screen bg-brand-bg text-brand-text">
    <Navbar />
    <div className="page-spinner"><Spinner /></div>
  </div>
);

export default PageSpinner;
