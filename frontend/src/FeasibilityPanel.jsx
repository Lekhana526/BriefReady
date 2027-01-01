import Icon from './Icons'

export default function FeasibilityPanel({ report }) {
  if (!report) {
    return (
      <div className="blush-card p-8 text-center text-sm" style={{ color: '#705069' }}>
        No feasibility report is available for this request yet.
      </div>
    )
  }

  const isHealthy = /feasible|ready|on track|low/i.test(report.status || '')
  const statusCls = isHealthy ? 'status-confirmed' : 'status-unclear'

  return (
    <div className="space-y-5">
      {/* Status Header & Key Metrics */}
      <section className="blush-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4" style={{ borderColor: '#EACBD5' }}>
          <div>
            <h3 className="section-title text-lg">Project Feasibility Report</h3>
            <p className="mt-0.5 text-xs" style={{ color: '#705069' }}>
              Evaluates requested features, timeline constraints, complexity, and missing information.
            </p>
          </div>
          <span className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold ${statusCls}`}>
            <Icon name={isHealthy ? 'check-circle' : 'alert'} size={14} />
            {report.status}
          </span>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl border p-4" style={{ background: '#FFF8F6', borderColor: '#EACBD5' }}>
            <p className="text-xs font-bold uppercase tracking-wider" style={{ color: '#705069' }}>
              Requested Features
            </p>
            <p className="mt-1.5 text-3xl font-extrabold tabular-nums" style={{ color: '#452343' }}>
              {report.requested_features}
            </p>
          </div>
          <div className="rounded-xl border p-4" style={{ background: '#D4F1D9', borderColor: '#A8E2B3' }}>
            <p className="text-xs font-bold uppercase tracking-wider" style={{ color: '#12633B' }}>
              Confirmed Features
            </p>
            <p className="mt-1.5 text-3xl font-extrabold tabular-nums" style={{ color: '#12633B' }}>
              {report.confirmed_features}
            </p>
          </div>
          <div className="rounded-xl border p-4" style={{ background: '#FDDCC1', borderColor: '#F4B98E' }}>
            <p className="text-xs font-bold uppercase tracking-wider" style={{ color: '#A83A16' }}>
              Unresolved Items
            </p>
            <p className="mt-1.5 text-3xl font-extrabold tabular-nums" style={{ color: '#A83A16' }}>
              {report.unresolved_requirements}
            </p>
          </div>
        </div>
      </section>

      {/* Concerns & Risks */}
      <section className="space-y-3">
        <h4 className="section-title text-base">
          Identified Concerns &amp; Discussion Points ({(report.concerns || []).length})
        </h4>
        {!report.concerns?.length ? (
          <div className="blush-card p-6 text-sm font-medium" style={{ color: '#12633B' }}>
            No major feasibility concerns detected.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {report.concerns.map((c, idx) => {
              const isConflict = /conflict|risk|high/i.test(c.category || '')
              const border = isConflict ? '#DC2626' : '#E45C0E'
              const badgeCls = isConflict ? 'status-missing' : 'status-unclear'
              return (
                <div
                  key={idx}
                  className="blush-card p-5"
                  style={{ borderLeft: `4px solid ${border}` }}
                >
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${badgeCls}`}>
                      {c.category}
                    </span>
                    {c.requirement_id && (
                      <span className="status-neutral rounded-full px-2 py-0.5 text-[11px] font-semibold">
                        {c.requirement_id.toUpperCase()}
                      </span>
                    )}
                  </div>
                  <p className="text-sm font-bold" style={{ color: '#452343' }}>
                    {c.message}
                  </p>
                  {c.evidence && (
                    <p className="mt-2 rounded-xl border px-3 py-1.5 text-xs italic" style={{ background: '#FFF8F6', borderColor: '#EACBD5', color: '#452343' }}>
                      “{c.evidence}”
                    </p>
                  )}
                  <p className="mt-2.5 text-xs font-semibold" style={{ color: '#994F7E' }}>
                    Recommendation: {c.recommendation}
                  </p>
                </div>
              )
            })}
          </div>
        )}
      </section>

      {report.disclaimer && (
        <p className="flex items-start gap-2 rounded-xl border px-4 py-3 text-xs leading-relaxed" style={{ background: '#FFFFFF', borderColor: '#EACBD5', color: '#705069' }}>
          <Icon name="shield" size={15} className="mt-0.5 shrink-0 text-[#994F7E]" />
          <span>{report.disclaimer}</span>
        </p>
      )}
    </div>
  )
}
