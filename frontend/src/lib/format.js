export function formatMinToTime(minutes) {
  if (minutes === null || minutes === undefined || Number.isNaN(Number(minutes))) {
    return "N/A";
  }
  const m = Math.max(0, Math.round(Number(minutes)));
  const hh = Math.floor(m / 60) % 24;
  const mm = m % 60;
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

export function formatWindow(startMin, endMin) {
  if (startMin === null || startMin === undefined || endMin === null || endMin === undefined) {
    return "Deferred";
  }
  return `${formatMinToTime(startMin)}–${formatMinToTime(endMin)}`;
}

export function deptClass(dept) {
  if (dept === "S&T") return "SNT";
  if (dept === "TRD") return "TRD";
  return "ENG";
}

export function deptBadgeClass(dept) {
  if (dept === "S&T") return "badge badge-snt";
  if (dept === "TRD") return "badge badge-trd";
  return "badge badge-eng";
}

export function priorityBadgeClass(priority) {
  if (priority === "Critical") return "badge badge-error";
  if (priority === "High") return "badge badge-warning";
  if (priority === "Medium") return "badge badge-info";
  return "badge badge-neutral";
}

export function formatRelativeDate(isoStr) {
  if (!isoStr) return "";
  try {
    const d = new Date(isoStr);
    return d.toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch (_) {
    return isoStr;
  }
}

export function riskTier(score) {
  if (score >= 82) return { label: "Critical", cls: "badge badge-error" };
  if (score >= 68) return { label: "High", cls: "badge badge-warning" };
  if (score >= 50) return { label: "Moderate", cls: "badge badge-info" };
  return { label: "Low", cls: "badge badge-neutral" };
}
