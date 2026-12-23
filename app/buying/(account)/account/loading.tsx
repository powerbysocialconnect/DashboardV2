export default function BuyingAccountLoading() {
  return (
    <div className="pc-buy-hub" aria-busy="true" aria-label="Loading account">
      <header className="pc-buy-hub-head">
        <h1>Your account</h1>
        <div className="pc-buy-skel-line is-crumb" />
      </header>
      <div className="pc-buy-hub-grid">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="pc-buy-skel-hub-card">
            <div className="pc-buy-skel-icon" />
            <div className="pc-buy-skel-lines">
              <div className="pc-buy-skel-line is-main" />
              <div className="pc-buy-skel-line is-sub" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
