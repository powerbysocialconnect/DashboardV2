import { ChevronDown, ChevronRight, Search } from "lucide-react";

export default function BuyingOrdersLoading() {
  return (
    <div className="pc-buy-skel is-orders" aria-busy="true" aria-label="Loading orders">
      <div className="pc-buy-crumb" aria-hidden="true">
        <span>Account</span>
        <ChevronRight size={12} strokeWidth={2} />
        <span>Orders</span>
      </div>
      <div className="pc-buy-orders-head">
        <h1>Orders</h1>
        <div className="pc-buy-search" aria-hidden="true">
          <Search size={16} strokeWidth={1.9} className="pc-buy-search-icon" />
          <input type="search" placeholder="Search item, stall or order number" disabled />
        </div>
      </div>
      <div className="pc-buy-tabs-bar" aria-hidden="true">
        <div className="pc-buy-filters">
          {["All", "On the way", "Finished", "Problems"].map((label, i) => (
            <button key={label} type="button" aria-pressed={i === 0} disabled>
              {label}
            </button>
          ))}
        </div>
        <div className="pc-buy-date-row">
          <span className="pc-buy-skel-line is-count" />
          <div className="pc-buy-select">
            <button type="button" className="pc-buy-select-btn" disabled>
              <span>All time</span>
              <ChevronDown size={16} strokeWidth={1.9} />
            </button>
          </div>
        </div>
      </div>
      <div className="pc-buy-orders-v2">
        {[0, 1, 2].map((i) => (
          <div key={i} className="pc-buy-skel-card">
            <div className="pc-buy-skel-head">
              <div className="pc-buy-skel-line is-meta" />
              <div className="pc-buy-skel-line is-meta" />
            </div>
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
    </div>
  );
}
