import { useRef } from "react";
import Navbar from "./components/Navbar.jsx";
import HeroCarousel from "./components/HeroCarousel.jsx";
import ContinueWatchingRow from "./components/ContinueWatchingRow.jsx";
import BecauseYouLikedRow from "./components/BecauseYouLikedRow.jsx";
import MediaSlider, { ENDPOINTS } from "./components/MediaSlider.jsx";
import { comingSoonEndpoints, isEarlierSeries, isOutMovie, latestTvEndpoint, trendingTvEndpoints } from "./utils/releases.js";
import Footer from "./components/Footer.jsx";
import BackToTop from "./components/BackToTop.jsx";
import { usePageMeta } from "./hooks/usePageMeta.js";

const App = () => {
  usePageMeta({
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: "EZ Movies",
      url: `${window.location.origin}${import.meta.env.BASE_URL}`,
      potentialAction: {
        "@type": "SearchAction",
        target: `${window.location.origin}${import.meta.env.BASE_URL}search?q={search_term_string}`,
        "query-input": "required name=search_term_string",
      },
    },
  });

  const tvSectionRef = useRef(null);
  const movieSectionRef = useRef(null);
  const upcomingRef = useRef(null);

  return (
    <main className="select-none home-page">
      {/* Background pattern */}
      <div className="pattern" />
      <div className="footer-img" />

      {/* Sticky Navbar */}
      <Navbar />

      {/* Hero Carousel — full width, below nav */}
      <HeroCarousel />

      {/* Content sections */}
      <div className="home-content-wrapper page-body">

        {/* Continue Watching (logged-in users only) */}
        <ContinueWatchingRow />

        {/* TV series that started in the last 12 months (F28) */}
        <MediaSlider
          title="Latest Popular TV Shows"
          endpoint={latestTvEndpoint()}
          accentColor="amber"
          sectionRef={tvSectionRef}
        />

        {/* Trending this week, series that started earlier (F29) */}
        <MediaSlider
          title="Trending Popular TV Shows"
          endpoint={trendingTvEndpoints()}
          keep={isEarlierSeries}
          inOrder
          accentColor="amber"
        />

        {/* Most Popular Movies */}
        <MediaSlider
          title="Trending Popular Movies"
          endpoint={ENDPOINTS.popularMovies}
          keep={isOutMovie}
          accentColor="indigo"
          sectionRef={movieSectionRef}
        />

        {/* Upcoming Movies */}
        <MediaSlider
          title="Latest Movies"
          endpoint={ENDPOINTS.upcoming}
          keep={isOutMovie}
          accentColor="cyan"
          sectionRef={upcomingRef}
        />

        {/* Coming soon (F13): unreleased movies and new TV series, with their date and a 🔔 reminder */}
        <MediaSlider
          title="Coming Soon"
          endpoint={comingSoonEndpoints()}
          accentColor="rose"
          comingSoon
        />

        {/* Personalized recommendations (logged-in users only) */}
        <BecauseYouLikedRow mediaType="movie" />
        <BecauseYouLikedRow mediaType="tv" />

        {/* Footer */}
        <Footer />
      </div>

      <BackToTop />
    </main>
  );
};

export default App;
