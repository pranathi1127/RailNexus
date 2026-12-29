import React, { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { FlashText, RevealSection } from "../components/ui/ScrollFlash";
import { IconAlert, IconLayers, IconPin, IconRail } from "../components/ui/Icons";
import { formatWindow } from "../lib/format";

function getSectionStatus(sec) {
  if (sec.has_delayed_train) return { key: "delayed", label: "Delayed Train", color: "#fe704b" };
  if (sec.has_shared_block) return { key: "shared", label: "Shared Block", color: "#c4d8c6" };
  if (sec.scheduled_block_count > 0) return { key: "scheduled", label: "Block Scheduled", color: "#6c8774" };
  return { key: "normal", label: "Active Traffic", color: "#5b5d5a" };
}

function LeafletCorridorMap({ sections, selectedId, onSelect, resolvedDark }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layerGroupRef = useRef(null);
  const tileRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center: [17.05, 81.95],
      zoom: 8,
      scrollWheelZoom: true,
    });
    mapRef.current = map;
    layerGroupRef.current = L.layerGroup().addTo(map);
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (tileRef.current) {
      map.removeLayer(tileRef.current);
    }
    const url = resolvedDark
      ? "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
      : "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png";
    tileRef.current = L.tileLayer(url, {
      attribution: "&copy; OpenStreetMap &copy; CARTO",
      maxZoom: 18,
    }).addTo(map);
  }, [resolvedDark]);

  useEffect(() => {
    const lg = layerGroupRef.current;
    if (!lg) return;
    lg.clearLayers();
    const bounds = [];

    sections.forEach((sec) => {
      const st = getSectionStatus(sec);
      const isSelected = sec.id === selectedId;
      const latlngs = [
        [sec.from_lat, sec.from_lng],
        [sec.to_lat, sec.to_lng],
      ];
      bounds.push(latlngs[0], latlngs[1]);

      const line = L.polyline(latlngs, {
        color: st.color,
        weight: isSelected ? 8 : 5,
        opacity: isSelected ? 1 : 0.85,
        dashArray: st.key === "delayed" ? "8 6" : undefined,
      }).addTo(lg);
      line.on("click", () => onSelect(sec.id));
      line.bindTooltip(
        `<strong>${sec.id}</strong> ${sec.name}<br/>${st.label} · ${sec.scheduled_block_count} block(s)`,
        { sticky: true }
      );

      const marker = L.circleMarker([sec.from_lat, sec.from_lng], {
        radius: isSelected ? 7 : 5,
        fillColor: st.color,
        color: resolvedDark ? "#191f1f" : "#faf9f6",
        weight: 2,
        fillOpacity: 1,
      }).addTo(lg);
      marker.on("click", () => onSelect(sec.id));
    });

    if (bounds.length && mapRef.current) {
      mapRef.current.fitBounds(bounds, { padding: [28, 28], maxZoom: 10 });
    }
  }, [sections, selectedId, resolvedDark, onSelect]);

  return (
    <div
      ref={containerRef}
      style={{
        width: "100%",
        height: 460,
        borderRadius: "var(--radius-md)",
        overflow: "hidden",
        border: "1px solid var(--color-border-subtle)",
        background: "var(--color-bg-subtle)",
      }}
      aria-label="Interactive geographical railway corridor map"
    />
  );
}

function SchematicCorridor({ sections, selectedId, onSelect }) {
  const width = 900;
  const height = 220;
  const padX = 48;
  const stepX = sections.length > 1 ? (width - padX * 2) / sections.length : 100;

  return (
    <div
      style={{
        overflowX: "auto",
        border: "1px solid var(--color-border-subtle)",
        borderRadius: "var(--radius-md)",
        background: "var(--color-surface-elevated)",
        padding: "var(--space-4)",
      }}
    >
      <svg
        viewBox={`0 0 ${width} ${height}`}
        style={{ width: "100%", minWidth: 720, height: "auto", display: "block" }}
        role="img"
        aria-label="Schematic corridor diagram of 20 railway sections from Vijayawada to Visakhapatnam"
      >
        <title>Vijayawada to Visakhapatnam Corridor Schematic</title>
        <text x={padX} y={24} fill="var(--color-text-muted)" fontSize="11" fontFamily="var(--font-family-mono)">
          KM 430.0 BZA
        </text>
        <text
          x={width - padX}
          y={24}
          textAnchor="end"
          fill="var(--color-text-muted)"
          fontSize="11"
          fontFamily="var(--font-family-mono)"
        >
          VSKP KM 783.4
        </text>

        {sections.map((sec, i) => {
          const x1 = padX + i * stepX;
          const x2 = x1 + stepX;
          const y = i % 2 === 0 ? 110 : 110;
          const st = getSectionStatus(sec);
          const isSel = sec.id === selectedId;
          return (
            <g
              key={sec.id}
              style={{ cursor: "pointer" }}
              onClick={() => onSelect(sec.id)}
              tabIndex={0}
              role="button"
              aria-label={`Select ${sec.id} ${sec.name}, ${st.label}`}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelect(sec.id);
                }
              }}
            >
              <line
                x1={x1}
                y1={y}
                x2={x2}
                y2={y}
                stroke={st.color}
                strokeWidth={isSel ? 12 : 7}
                strokeDasharray={st.key === "delayed" ? "6 4" : undefined}
              />
              <circle
                cx={x1}
                cy={y}
                r={isSel ? 7 : 4.5}
                fill="var(--color-surface-elevated)"
                stroke={st.color}
                strokeWidth={2.5}
              />
              <text
                x={(x1 + x2) / 2}
                y={i % 2 === 0 ? 78 : 148}
                textAnchor="middle"
                fontSize="9.5"
                fontFamily="var(--font-family-mono)"
                fontWeight={isSel ? "700" : "500"}
                fill={isSel ? "var(--color-primary)" : "var(--color-text-secondary)"}
              >
                {sec.id.replace("SEC-", "S")}
              </text>
              {sec.has_shared_block ? (
                <text
                  x={(x1 + x2) / 2}
                  y={i % 2 === 0 ? 92 : 162}
                  textAnchor="middle"
                  fontSize="8.5"
                  fill="var(--color-primary)"
                  fontFamily="var(--font-family-mono)"
                >
                  GRP
                </text>
              ) : null}
            </g>
          );
        })}
        {sections.length ? (
          <circle
            cx={padX + sections.length * stepX}
            cy={110}
            r={5}
            fill="var(--color-text-primary)"
          />
        ) : null}
      </svg>
    </div>
  );
}

export function NetworkMapPage({ sections, resolvedDark, onNavigate }) {
  const [filter, setFilter] = useState("all");
  const [mode, setMode] = useState("leaflet");
  const [selectedId, setSelectedId] = useState(sections?.[0]?.id || "SEC-01");

  const filteredSections = useMemo(() => {
    const list = sections || [];
    if (filter === "shared") return list.filter((s) => s.has_shared_block);
    if (filter === "delayed") return list.filter((s) => s.has_delayed_train);
    if (filter === "high_risk") return list.filter((s) => s.max_risk_score >= 75);
    return list;
  }, [sections, filter]);

  const selected =
    (sections || []).find((s) => s.id === selectedId) || filteredSections[0] || null;

  return (
    <div className="view-enter" style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)" }}>
      <RevealSection as="div" className="page-header">
        <div className="page-header-copy">
          <h1><FlashText text="Railway Network Map" /></h1>
          <p>
            <FlashText
              text="Spatial corridor view of Vijayawada-Visakhapatnam sections, scheduled maintenance possessions, shared blocks, and delayed train movements."
              stepMs={16}
            />
          </p>
        </div>
        <div className="page-actions">
          <div role="group" aria-label="Map view mode" style={{ display: "flex", gap: 4 }}>
            <button
              type="button"
              className={`btn btn-sm ${mode === "leaflet" ? "btn-primary" : "btn-secondary"}`}
              aria-pressed={mode === "leaflet"}
              onClick={() => setMode("leaflet")}
            >
              Geographic Map
            </button>
            <button
              type="button"
              className={`btn btn-sm ${mode === "schematic" ? "btn-primary" : "btn-secondary"}`}
              aria-pressed={mode === "schematic"}
              onClick={() => setMode("schematic")}
            >
              Schematic Diagram
            </button>
          </div>
        </div>
      </RevealSection>
      <div className="card">
        <div className="toolbar">
          <div className="toolbar-group" role="group" aria-label="Filter sections">
            {[
              { id: "all", label: `All Sections (${sections?.length || 0})` },
              {
                id: "shared",
                label: `Shared Blocks (${(sections || []).filter((s) => s.has_shared_block).length})`,
              },
              {
                id: "delayed",
                label: `Delayed Trains (${(sections || []).filter((s) => s.has_delayed_train).length})`,
              },
              {
                id: "high_risk",
                label: `High Risk >= 75 (${(sections || []).filter((s) => s.max_risk_score >= 75).length})`,
              },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                className={`btn btn-sm ${filter === f.id ? "btn-primary" : "btn-secondary"}`}
                aria-pressed={filter === f.id}
                onClick={() => setFilter(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-3)", fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)" }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
              <span style={{ width: 14, height: 4, background: "#c4d8c6", border: "1px solid #5b5d5a", display: "inline-block" }} />
              Shared Block
            </span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
              <span style={{ width: 14, height: 4, background: "#6c8774", display: "inline-block" }} />
              Scheduled
            </span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
              <span style={{ width: 14, height: 4, borderTop: "3px dashed #fe704b", display: "inline-block" }} />
              Delayed Train
            </span>
          </div>
        </div>

        <div className="card-body">
          <div className="grid-map">
            {mode === "leaflet" ? (
              <LeafletCorridorMap
                sections={filteredSections}
                selectedId={selected?.id}
                onSelect={setSelectedId}
                resolvedDark={resolvedDark}
              />
            ) : (
              <SchematicCorridor
                sections={filteredSections}
                selectedId={selected?.id}
                onSelect={setSelectedId}
              />
            )}

            {/* Section Inspector */}
            <aside
              aria-label="Selected section details"
              style={{
                background: "var(--color-bg-subtle)",
                border: "1px solid var(--color-border-subtle)",
                borderRadius: "var(--radius-md)",
                padding: "var(--space-4)",
                display: "flex",
                flexDirection: "column",
                gap: "var(--space-4)",
              }}
            >
              {selected ? (
                <>
                  <div>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                      <span className="mono" style={{ fontSize: "var(--font-size-xs)", fontWeight: 700, color: "var(--color-primary)" }}>
                        {selected.id}
                      </span>
                      <span className="badge badge-neutral">{selected.division}</span>
                    </div>
                    <h2 style={{ fontSize: "var(--font-size-lg)", marginTop: 4 }}>{selected.name}</h2>
                    <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginTop: 2 }}>
                      <IconPin size={12} style={{ verticalAlign: "-2px" }} /> Km {selected.from_km} - {selected.to_km} ({selected.length_km} km) · {selected.track_count} tracks · {selected.speed_limit_kmph} km/h
                    </div>
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: "var(--space-2)", fontSize: "var(--font-size-xs)" }}>
                    <div style={{ background: "var(--color-surface)", padding: "var(--space-2) var(--space-3)", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border-subtle)" }}>
                      <div style={{ color: "var(--color-text-muted)" }}>Pending Requests</div>
                      <div className="mono" style={{ fontSize: "var(--font-size-lg)", fontWeight: 600 }}>{selected.request_count}</div>
                    </div>
                    <div style={{ background: "var(--color-surface)", padding: "var(--space-2) var(--space-3)", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border-subtle)" }}>
                      <div style={{ color: "var(--color-text-muted)" }}>Max ML Risk</div>
                      <div className="mono" style={{ fontSize: "var(--font-size-lg)", fontWeight: 600 }}>{selected.max_risk_score}</div>
                    </div>
                  </div>

                  <div>
                    <h3 style={{ fontSize: "var(--font-size-xs)", textTransform: "uppercase", letterSpacing: "var(--letter-spacing-wide)", color: "var(--color-text-muted)", marginBottom: 6 }}>
                      <IconLayers size={12} style={{ verticalAlign: "-2px", marginRight: 4 }} />
                      Scheduled Blocks ({selected.scheduled_blocks.length})
                    </h3>
                    {selected.scheduled_blocks.length ? (
                      <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 6 }}>
                        {selected.scheduled_blocks.map((b) => (
                          <li
                            key={b.request_id}
                            style={{
                              background: "var(--color-surface)",
                              border: "1px solid var(--color-border-subtle)",
                              borderRadius: "var(--radius-sm)",
                              padding: "6px 10px",
                              fontSize: "var(--font-size-xs)",
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                              gap: 8,
                            }}
                          >
                            <div>
                              <span className="mono" style={{ fontWeight: 600 }}>{b.request_id}</span>
                              {b.is_shared_block ? (
                                <span className="badge badge-shared" style={{ marginInlineStart: 6, fontSize: "0.65rem" }}>
                                  {b.block_group_id}
                                </span>
                              ) : null}
                            </div>
                            <span className="mono" style={{ color: "var(--color-text-secondary)" }}>
                              {formatWindow(b.start_min, b.end_min)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>
                        No blocks placed in current window.
                      </div>
                    )}
                  </div>

                  <div>
                    <h3 style={{ fontSize: "var(--font-size-xs)", textTransform: "uppercase", letterSpacing: "var(--letter-spacing-wide)", color: "var(--color-text-muted)", marginBottom: 6 }}>
                      <IconRail size={12} style={{ verticalAlign: "-2px", marginRight: 4 }} />
                      Train Movements ({selected.trains.length})
                    </h3>
                    <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 6 }}>
                      {selected.trains.map((t) => (
                        <li
                          key={t.id}
                          style={{
                            background: "var(--color-surface)",
                            border: "1px solid var(--color-border-subtle)",
                            borderRadius: "var(--radius-sm)",
                            padding: "6px 10px",
                            fontSize: "var(--font-size-xs)",
                          }}
                        >
                          <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                            <strong className="mono">{t.train_number}</strong>
                            <span className="mono">
                              {formatWindow(t.entry_min + t.scheduled_delay_min, t.exit_min + t.scheduled_delay_min)}
                            </span>
                          </div>
                          <div style={{ color: "var(--color-text-muted)", display: "flex", justifyContent: "space-between", marginTop: 2 }}>
                            <span>{t.train_name} ({t.direction})</span>
                            {t.scheduled_delay_min > 0 ? (
                              <span style={{ color: "var(--color-warning)", fontWeight: 600 }}>
                                <IconAlert size={11} style={{ verticalAlign: "-1px" }} /> +{t.scheduled_delay_min}m
                              </span>
                            ) : (
                              <span>On time</span>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => onNavigate("planning")}
                  >
                    Inspect in Gantt Planner
                  </button>
                </>
              ) : (
                <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)" }}>
                  Select a railway section on the corridor to inspect schedules and traffic.
                </div>
              )}
            </aside>
          </div>
        </div>
      </div>
    </div>
  );
}
