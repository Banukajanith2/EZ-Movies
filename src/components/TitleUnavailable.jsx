import { Link } from "react-router-dom";
import Navbar from "./Navbar";
import Footer from "./Footer";

/** Watch page of a title hidden in the admin panel (F18). */
const TitleUnavailable = ({ title }) => (
  <div className="bg-brand-bg text-brand-text min-h-screen fade-in">
    <Navbar />
    <main className="title-unavailable">
      <span className="title-unavailable-icon" aria-hidden="true">🚫</span>
      <h1 className="title-unavailable-heading">Not available</h1>
      <p className="title-unavailable-text">
        {title ? <><b>{title}</b> isn&apos;t</> : "This title isn't"} available on EZ Movies.
      </p>
      <Link to="/" className="title-unavailable-btn">Back to home</Link>
    </main>
    <div className="adm-footer"><Footer /></div>
  </div>
);

export default TitleUnavailable;
