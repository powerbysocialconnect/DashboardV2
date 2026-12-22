export default function BuyingOrdersLoading() {
  return (
    <div className="pc-buy-skel" aria-busy="true" aria-label="Loading orders">
      <div className="pc-buy-skel-line is-crumb" />
      <div className="pc-buy-skel-line is-title" />
      <div className="pc-buy-skel-toolbar">
        <div className="pc-buy-skel-box is-search" />
        <div className="pc-buy-skel-box is-select" />
      </div>
      <div className="pc-buy-skel-tabs">
        <div className="pc-buy-skel-line is-tab" />
        <div className="pc-buy-skel-line is-tab" />
        <div className="pc-buy-skel-line is-tab" />
        <div className="pc-buy-skel-line is-tab" />
      </div>
      {[0, 1, 2].map((i) => (
        <div key={i} className="pc-buy-skel-card">
          <div className="pc-buy-skel-head" />
          <div className="pc-buy-skel-body">
            <div className="pc-buy-skel-photo" />
            <div className="pc-buy-skel-lines">
              <div className="pc-buy-skel-line is-badge" />
              <div className="pc-buy-skel-line is-main" />
              <div className="pc-buy-skel-line is-sub" />
            </div>
            <div className="pc-buy-skel-actions">
              <div className="pc-buy-skel-box is-btn" />
              <div className="pc-buy-skel-box is-btn" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
