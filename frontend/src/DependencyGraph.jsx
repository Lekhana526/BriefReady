import { useMemo, useState } from 'react'
import Icon from './Icons'

const STATUS_STYLE = {
  Confirmed: { fill: '#D4F1D9', stroke: '#16944F', text: '#12633B', badge: 'status-confirmed' },
  Unclear: { fill: '#FDDCC1', stroke: '#E45C0E', text: '#A83A16', badge: 'status-unclear' },
  Missing: { fill: '#FEE2E2', stroke: '#DC2626', text: '#B91C1C', badge: 'status-missing' },
}

const shortLabel = (text = '', max = 28) =>
  text.length > max ? `${text.slice(0, max - 1)}…` : text

export default function DependencyGraph({ data, busy, onRefresh }) {
  const [selectedId, setSelectedId] = useState(null)

  const layout = useMemo(() => {
    if (!data?.nodes?.length) return null
    const nodes = data.nodes
    const edges = data.edges || []
    const nodeMap = new Map(nodes.map((n) => [n.id, n]))

    // Compute topological level: prerequisites (depends_on_id) sit above dependents (requirement_id)
    const level = new Map(nodes.map((n) => [n.id, 0]))
    for (let pass = 0; pass < nodes.length; pass++) {
      let changed = false
      for (const e of edges) {
        const prereqLvl = level.get(e.depends_on_id) ?? 0
        const reqLvl = level.get(e.requirement_id) ?? 0
        if (reqLvl <= prereqLvl) {
          level.set(e.requirement_id, Math.min(prereqLvl + 1, nodes.length - 1))
          changed = true
        }
      }
      if (!changed) break
    }

    const groups = new Map()
    const orderIdx = new Map((data.build_order || []).map((id, idx) => [id, idx]))
    const sorted = [...nodes].sort((a, b) => (orderIdx.get(a.id) ?? 999) - (orderIdx.get(b.id) ?? 999))
    for (const n of sorted) {
      const lvl = level.get(n.id) ?? 0
      if (!groups.has(lvl)) groups.set(lvl, [])
      groups.get(lvl).push(n)
    }

    const levels = [...groups.keys()].sort((a, b) => a - b)
    const maxCols = Math.max(1, ...levels.map((l) => groups.get(l).length))
    const colGap = 220
    const rowGap = 136
    const padX = 120
    const padY = 66
    const width = Math.max(720, (maxCols - 1) * colGap + padX * 2)
    const height = Math.max(240, (levels.length - 1) * rowGap + padY * 2)

    const pos = new Map()
    levels.forEach((lvl, rowIdx) => {
      const rowNodes = groups.get(lvl)
      const rowWidth = (rowNodes.length - 1) * colGap
      const startX = (width - rowWidth) / 2
      const y = padY + rowIdx * rowGap
      rowNodes.forEach((n, colIdx) => {
        pos.set(n.id, { x: startX + colIdx * colGap, y })
      })
    })

    return { width, height, pos, nodeMap, edges, nodes }
  }, [data])

  if (!data) {
    return (
      <div className="blush-card flex flex-col items-center justify-center px-6 py-14 text-center">
        <span className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl text-white" style={{ background: '#994F7E' }}>
          <Icon name="git-branch" size={24} />
        </span>
        <h3 className="font-heading text-lg font-bold" style={{ color: '#452343' }}>
          Requirement Dependency Mapper
        </h3>
        <p className="mt-1.5 max-w-md text-sm" style={{ color: '#705069' }}>
          See which requirements depend on others so you know what must be decided or built first.
        </p>
        <button type="button" className="btn-primary mt-5" disabled={busy} onClick={onRefresh}>
          <Icon name="git-branch" size={16} />
          <span>{busy ? 'Mapping Dependencies…' : 'Map Dependencies'}</span>
        </button>
      </div>
    )
  }

  const edges = data.edges || []
  const nodeMap = layout?.nodeMap || new Map()
  const activeEdges = selectedId
    ? edges.filter((e) => e.requirement_id === selectedId || e.depends_on_id === selectedId)
    : edges

  return (
    <div className="space-y-5">
      {/* Summary & Refresh Bar */}
      <div className="blush-card flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <h3 className="section-title text-base">Dependency Graph</h3>
          <p className="mt-0.5 text-sm" style={{ color: '#705069' }}>
            {data.summary || 'Arrows point from prerequisites to the features that depend on them.'}
          </p>
        </div>
        <button type="button" className="btn-outline btn-sm" disabled={busy} onClick={onRefresh}>
          <Icon name="git-branch" size={14} />
          <span>{busy ? 'Refreshing…' : 'Refresh Graph'}</span>
        </button>
      </div>

      {/* Visual SVG Graph with Nodes & Arrows */}
      {layout && (
        <div className="blush-card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-3 text-xs" style={{ borderColor: '#EACBD5', background: '#FFF8F6' }}>
            <span className="font-semibold" style={{ color: '#452343' }}>
              Click any node to inspect its dependencies ({data.nodes.length} nodes · {edges.length} links)
            </span>
            {selectedId && (
              <button type="button" className="btn-ghost" onClick={() => setSelectedId(null)}>
                Clear selection
              </button>
            )}
          </div>

          <div className="overflow-x-auto p-4" style={{ background: '#FFF8F6' }}>
            <svg
              viewBox={`0 0 ${layout.width} ${layout.height}`}
              className="mx-auto block h-auto min-w-[640px] w-full"
              role="img"
              aria-label="Requirement dependency graph"
            >
              <defs>
                <marker id="dep-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#994F7E" />
                </marker>
                <marker id="dep-arrow-active" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#452343" />
                </marker>
              </defs>

              {/* Edges (Prerequisite -> Dependent) */}
              {edges.map((e) => {
                const from = layout.pos.get(e.depends_on_id)
                const to = layout.pos.get(e.requirement_id)
                if (!from || !to) return null
                const isHighlighted = !selectedId || e.requirement_id === selectedId || e.depends_on_id === selectedId
                const startY = from.y + 30
                const endY = to.y - 34
                const midY = (startY + endY) / 2
                const d = `M ${from.x} ${startY} C ${from.x} ${midY}, ${to.x} ${midY}, ${to.x} ${endY}`
                return (
                  <g key={e.id} opacity={isHighlighted ? 1 : 0.2}>
                    <path
                      d={d}
                      fill="none"
                      stroke={selectedId && isHighlighted ? '#452343' : '#994F7E'}
                      strokeWidth={selectedId && isHighlighted ? 2.5 : 1.8}
                      markerEnd={selectedId && isHighlighted ? 'url(#dep-arrow-active)' : 'url(#dep-arrow)'}
                    />
                  </g>
                )
              })}

              {/* Nodes (Rounded pill cards with status circle) */}
              {data.nodes.map((n) => {
                const p = layout.pos.get(n.id)
                if (!p) return null
                const st = STATUS_STYLE[n.status] || STATUS_STYLE.Missing
                const isSelected = selectedId === n.id
                const isConnected =
                  !selectedId ||
                  isSelected ||
                  edges.some(
                    (e) =>
                      (e.requirement_id === selectedId && e.depends_on_id === n.id) ||
                      (e.depends_on_id === selectedId && e.requirement_id === n.id)
                  )

                return (
                  <g
                    key={n.id}
                    transform={`translate(${p.x}, ${p.y})`}
                    onClick={() => setSelectedId(isSelected ? null : n.id)}
                    style={{ cursor: 'pointer', opacity: isConnected ? 1 : 0.35 }}
                  >
                    <rect
                      x="-92"
                      y="-28"
                      width="184"
                      height="56"
                      rx="28"
                      fill="#FFFFFF"
                      stroke={isSelected ? '#452343' : st.stroke}
                      strokeWidth={isSelected ? 3 : 2}
                    />
                    <circle cx="-64" cy="0" r="16" fill={st.fill} stroke={st.stroke} strokeWidth="1.5" />
                    <text
                      x="-64"
                      y="4"
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="700"
                      fill={st.text}
                      fontFamily="DM Sans, sans-serif"
                    >
                      {n.id.toUpperCase()}
                    </text>
                    <text
                      x="-40"
                      y="-3"
                      fontSize="11.5"
                      fontWeight="700"
                      fill="#452343"
                      fontFamily="DM Sans, sans-serif"
                    >
                      {shortLabel(n.label, 19)}
                    </text>
                    <text
                      x="-40"
                      y="13"
                      fontSize="10"
                      fontWeight="600"
                      fill={st.text}
                      fontFamily="DM Sans, sans-serif"
                    >
                      {n.status}
                    </text>
                  </g>
                )
              })}
            </svg>
          </div>
        </div>
      )}

      {/* Recommended Build Order + Relationship Details */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="blush-card p-5">
          <h4 className="section-title mb-3 text-base">Recommended Build &amp; Decision Order</h4>
          <ol className="space-y-2">
            {(data.build_order || []).map((id, idx) => {
              const n = nodeMap.get(id)
              if (!n) return null
              const st = STATUS_STYLE[n.status] || STATUS_STYLE.Missing
              return (
                <li
                  key={id}
                  onClick={() => setSelectedId(selectedId === id ? null : id)}
                  className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs"
                  style={{
                    borderColor: selectedId === id ? '#994F7E' : '#EACBD5',
                    background: selectedId === id ? '#FCE8EE' : '#FFF8F6',
                  }}
                >
                  <span className="flex items-center gap-2.5 font-semibold" style={{ color: '#452343' }}>
                    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white" style={{ background: '#994F7E' }}>
                      {idx + 1}
                    </span>
                    <span>{n.label}</span>
                  </span>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${st.badge}`}>{n.status}</span>
                </li>
              )
            })}
          </ol>
        </section>

        <section className="blush-card p-5">
          <h4 className="section-title mb-3 text-base">
            {selectedId ? `Relationships for ${selectedId.toUpperCase()}` : 'All Requirement Relationships'}
          </h4>
          {activeEdges.length === 0 ? (
            <p className="rounded-xl border px-4 py-3 text-xs" style={{ background: '#FFF8F6', borderColor: '#EACBD5', color: '#705069' }}>
              No dependencies linked to this item.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {activeEdges.map((e) => (
                <li key={e.id} className="rounded-xl border p-3.5 text-xs" style={{ background: '#FFF8F6', borderColor: '#EACBD5' }}>
                  <p className="font-bold" style={{ color: '#452343' }}>
                    {e.depends_on_label} → {e.requirement_label}
                  </p>
                  <p className="mt-1 font-semibold" style={{ color: '#994F7E' }}>
                    {e.relationship}
                  </p>
                  <p className="mt-1" style={{ color: '#705069' }}>
                    {e.reason}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}
